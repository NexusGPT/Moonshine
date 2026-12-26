/* The days and hours of the sends, in the zone of the sending hours, and how they are said. */
import type { APPSENDING, APPSERVICE } from "../words.ts";
import { notReady } from "../not-connected.ts";
import { dayAfter, dayIn, sendDay, sendTime } from "../sequence-figures.ts";
import type { Seq } from "./types.ts";

export function sendingTimes(sending: typeof APPSENDING, service: typeof APPSERVICE, now: () => Date) {
  const plan = () => sendTime(sending, now()),
    dayNow = () => dayIn(sending.zone)(now()),
    dueDay = () => dayAfter(dayNow(), plan().day === "Today" ? 0 : 1);
  /** the day and hour a planned step goes: what is due today goes in what is left of the sending hours, else tomorrow */
  const goesAt = (day: string) =>
    day <= dueDay()
      ? plan().l
      : `${day === dayAfter(dayNow(), 1) ? "Tomorrow" : new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} ${sending.start}`;
  /** "Today 15:40" is said as "15:40", "Tomorrow 09:00" as "09:00 tomorrow" */
  const clock = (v: string) => v.replace(/^Today /, "").replace(/^Tomorrow (.*)$/, "$1 tomorrow");
  const goesFirst = (s: Pick<Seq, "rules">) => goesAt(sendDay(s, dueDay()));
  /* the screen says "dry run" of a step to come only when the messaging connection sends dry runs (words.ts APPSERVICE.live
     false), and one is connected; sending for real, or not known: queued, the next run sends it */
  const dryRuns = () => !notReady("messaging") && service?.live === false,
    dryNote = () => (dryRuns() ? ", dry run" : "");
  /** where a message to come goes from, and when; in dry run, that it does not go */
  const goesFrom = (account: string, when: string) =>
    `${dryRuns() ? "Not sent: dry run. Would go" : "Goes"} from your ${account} ${when}`;
  const firstStep = (s: Pick<Seq, "rules"> = {}) => {
    const when = goesFirst(s)
      .replace(/^To/, "to")
      .replace(/ (?=\S+$)/, " from ");
    return dryRuns()
      ? `Step 1 goes ${when} in dry run. Nothing is sent.`
      : `Queued: the next run sends step 1, ${when}.`;
  };
  /** a rule of a sequence, each with its own default when the saved list is short (server/app/schedule/sequences.ts ruleOn) */
  const rule = (s: Pick<Seq, "rules">, k: number) => s.rules?.[k] ?? [true, true, true, false][k];
  /** the sending hours of a sequence, as its rule "Weekdays only" has them */
  const hours = (s: Pick<Seq, "rules">) =>
    `${rule(s, 1) ? "Weekdays" : "Every day"}, ${sending.start} to ${sending.end}, ${sending.place} time`;
  return { plan, dueDay, goesAt, clock, goesFirst, dryRuns, dryNote, goesFrom, firstStep, rule, hours };
}
