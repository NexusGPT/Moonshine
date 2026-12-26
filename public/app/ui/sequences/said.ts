/* How a sequence and a person's run in it stand, in words. */
import type { Need } from "../../../../src/screen-types.ts";
import { dayTime } from "../last-contact.ts";
import { dayAfter, sendDay, stepCounts } from "../sequence-figures.ts";
import type { APPSERVICE } from "../words.ts";
import type { sendingTimes } from "./times.ts";
import type { Run, Runs, Said, Sent, Seq, Where } from "./types.ts";

export const initials = (n: string) =>
  n
    .split(/\s+/)
    .map(w => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

/** the days from the first step to step `i`, the last one when not said */
export const dayAt = (s: Pick<Seq, "steps">, i = s.steps.length) =>
  s.steps.slice(0, i + 1).reduce((a, x) => a + (x.d || 0), 0);

/* the values of the variables for one person */
/** SAMPLE outside a real installation; there the sector of the client is read from the CRM copy when the step goes (server sectorOf) */
export const sector = (n: Need | null, real: boolean) =>
  real
    ? ""
    : !n
      ? "infrastructure"
      : /grid|northvale|energy/i.test(n.client + n.clientTeam)
        ? "energy grid"
        : /fresco|market|retail|loyal/i.test(n.client + n.clientTeam)
          ? "retail"
          : /helix|pharma|valid|quality/i.test(n.client + n.clientTeam + n.need)
            ? "pharma"
            : "infrastructure";

export const fill = (text: string | undefined, v: { [variable: string]: string }) =>
  (text || "").replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);

/** the first line of a text that says something: a greeting is passed over */
export const gist = (text: string) => {
  const lines = text
    .split("\n")
    .map(x => x.trim())
    .filter(Boolean);
  return lines.find(x => x.replace(/\{\w+\}/g, "").length > 30) || lines[0] || "";
};

/** what happened to one step of a person, from its record: `dry` is false only for a real send, and is missing while the job sends it */
export const recordSaid = (x: Sent): Said & { kind: "sent" | "dry" | "failed" | "other" } => {
  if (x.failed) return { kind: "failed", st: `Failed: ${x.failed}`, tone: "bad", ic: "circle-alert" };
  if (x.dry === true) return { kind: "dry", st: "Not sent: dry run", tone: "mute", ic: "flask-conical" };
  if (x.dry !== false) return { kind: "other", st: "Sending, not confirmed yet", tone: "warn", ic: "hourglass" };
  if (x.already) return { kind: "other", st: `Not needed: already ${x.already}`, tone: "mute", ic: "check" };
  return { kind: "sent", st: "Sent", tone: "good", ic: "check" };
};
/** the Results title: every kind that happened, and always how many really went */
export const recordsLine = (records: Sent[]) => {
  const n = (kind: string) => records.filter(x => recordSaid(x).kind === kind).length,
    [dry, failed, other] = [n("dry"), n("failed"), n("other")];
  return [
    `${n("sent")} sent`,
    dry && `${dry} dry run${dry === 1 ? "" : "s"}`,
    failed && `${failed} failed`,
    other && `${other} other`
  ]
    .filter(Boolean)
    .join(", ");
};

export const stopped = (w: Said) => /stopped/i.test(w.st);

/** a connected account */
type Acc = { id: string; live?: boolean; paused?: boolean; sample?: boolean; state: string };
/** an account a step goes from: its name after "Your" and as the first word of a sentence, and whether it is on (a real account,
 *  not paused), a sample one, off, or not known */
export const accountOf = (from: string, service: typeof APPSERVICE, accounts: Acc[]) => {
  const mail = from === "Outlook",
    a = accounts.find(x => x.id === (mail ? "ol" : "li"));
  return {
    name: mail ? service.emailName : from === "LinkedIn" ? service.networkName : from,
    cap: mail ? service.emailCap : service.networkCap,
    is: !a
      ? "unknown"
      : a.live && !a.paused
        ? "on"
        : a.sample && !a.live && !a.paused && !/^(off|down)$/.test(a.state)
          ? "sample"
          : "off"
  };
};
/** for each step: the people it went to, those who replied after it and, on a first invitation, who accepted */
export const figuresOfSteps = (s: Seq, runs: { [personId: string]: Run }) => {
  return stepCounts(s, runs).map((c, i) =>
    i === 0 && s.steps[0].ch === "inv"
      ? { sent: c.sent, after: Object.values(runs).filter(r => r.accepted === true).length, word: "accepted" }
      : { sent: c.sent, after: c.replied, word: "replied" }
  );
};
/** the lines that depend on the connection: whether it runs campaigns, and whether it sends dry runs; `now` gives the saved runs */
export function linesOf(campaigns: () => boolean, times: ReturnType<typeof sendingTimes>, now: () => Runs) {
  const { dryNote, dryRuns, goesAt } = times;
  /** why a running sequence does not send, or why one paused or archived may still be sending, from its campaign's own record (runs[<id>]["@campaign"], the server's,
   *  server/app/schedule/sequence-campaigns.ts), else ""; such a sequence never shows as Running */
  const waitsFor = (s: Pick<Seq, "id" | "state">, runs = now()) => {
    const c = campaigns() ? runs[s.id]?.["@campaign"] : null;
    if (!c) return "";
    /* paused here, but the service did not take the pause yet */
    if (s.state !== "active") return (c.status === "active" && c.held?.trim()) || "";
    if (c.held?.trim()) return c.held.trim();
    return (
      { paused: "its campaign is paused", stopped: "its campaign was stopped: start a new sequence" }[c.status ?? ""] ??
      ""
    );
  };
  const stateOf = (s: Pick<Seq, "id" | "state">, runs?: Runs): Said & { why?: string } => {
    const why = waitsFor(s, runs);
    if (why && s.state !== "active")
      return { st: "Not stopped yet", tone: "warn", ic: "hourglass", why: `Not stopped yet: ${why}` };
    if (why) return { st: "Waiting", tone: "warn", ic: "hourglass", why: `Waiting: ${why}` };
    if (s.state === "active") return { st: "Running", tone: "good", ic: "live" };
    if (s.state === "archived") return { st: "Archived", tone: "mute", ic: "archive" };
    if (s.state === "paused") return { st: "Paused", tone: "mute", ic: "pause" };
    return { st: "Draft", tone: "warn", ic: "pencil" };
  };
  const sentAt = (x: Sent | undefined) => {
    if (!x) return "Done";
    const { kind, st } = recordSaid(x);
    return `${st}${kind === "sent" ? "" : ","} ${dayTime(x.on)}`;
  };
  /** a person's steps done, from their records: "dry run" only when every one of them was a dry run */
  const doneLine = (R: Run, s: Pick<Seq, "steps">, done: number): Where => {
    const n = s.steps.length,
      dry = Object.values(R.steps || {}).every(x => x?.dry === true) ? ", dry run" : "",
      at = Math.min(done, n - 1);
    return done >= n
      ? { at: n - 1, done: n, st: `Every step done${dry}`, tone: "good", ic: "check-check", next: "" }
      : {
          at,
          done,
          st: `Step ${done} done${dry}`,
          tone: "mute",
          ic: dry ? "flask-conical" : "check",
          next: s.steps[at].cond ? "When accepted" : `Day ${dayAt(s, at)}`
        };
  };
  /** who stopped a person ("replied": the sequences job, on a reply), or why their next step waits (held: the job's own words) */
  const runLine = (R: Run | null | undefined): Said | null => {
    if (R?.stopped)
      return R.stopped === "replied"
        ? { st: "Stopped: they replied", tone: "info", ic: "reply" }
        : typeof R.stopped === "string"
          ? { st: `Stopped: ${R.stopped}`, tone: "mute", ic: "octagon-x" }
          : { st: "Stopped by you", tone: "mute", ic: "circle-pause" };
    const held = typeof R?.held === "string" ? R.held : "";
    if (!held.trim()) return null;
    return {
      st: /^waiting\b/i.test(held) ? held[0].toUpperCase() + held.slice(1) : `Waiting: ${held}`,
      tone: "warn",
      ic: "hourglass"
    };
  };
  /** when step `i` of a person goes: a later step its own days after the one before it */
  const planned = (s: Seq, w: Where, i: number) => {
    if (i < w.done) return "";
    if (stopped(w)) return "Will not go: the sequence stopped";
    if (i === w.at)
      return w.day ? `${goesAt(w.day)}${dryNote()}` : s.steps[i].cond ? "Waits for the acceptance" : "Not planned yet";
    if (!w.day) return "Not planned yet";
    return `Planned ${goesAt(s.steps.slice(w.at + 1, i + 1).reduce((day, x) => sendDay(s, dayAfter(day, x.d || 0)), w.day))}`;
  };

  /** the way from a pick to a running sequence: what is done, and the one thing to do now */
  const guide = (s: Pick<Seq, "ready" | "people" | "steps">) => {
    const n = s.steps.length,
      checked = s.steps.filter(x => x.ok).length;
    return {
      at: s.people ? 3 : checked < n ? 1 : 2,
      start: `From "${s.ready}"`,
      check: `${checked} of ${n} checked`,
      add: s.people ? `${s.people} people${dryNote()}` : `Then it starts${dryRuns() ? ", in dry run" : ""}`,
      /** the first step to check, -1 when every one is */
      next: s.steps.findIndex(x => !x.ok)
    };
  };
  const fitNote = (s: Pick<Seq, "fitted">) =>
    s.fitted?.length ? `Changed to run as a campaign: ${s.fitted.join("; ")}.` : "";
  return { waitsFor, stateOf, sentAt, doneLine, runLine, planned, guide, fitNote };
}
