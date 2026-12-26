/* The figures of the Sequences overview, read from x.sequences itself: the steps that went on each of the seven days before
   today, the steps due today and on each of the six days after, and today's sends against the team's limits a day.
   The rules are the sequences job's (server/app/schedule/sequences.ts and when.ts): a day is a day of the sending hours' time zone;
   step 1 is due at once, a later step its d days after the step before; a step that waits for an accepted invitation (cond)
   has no day yet; a stopped person, or one whose step failed, has nothing due, and a step overdue goes today; with the rule
   "Weekdays only" nothing goes on Saturday or Sunday: what falls there goes on Monday. A limit counts the real sends of the day
   (dry: false, not failed, not already sent) and the claims of the timer not answered yet, by the Team screen's limit key. */

/** The Team screen's limits a day until the team saves its own (server/app/schedule/sequences.ts LIMITS). */
export const LIMITS = Object.freeze({ inv: 20, msg: 40, inm: 25, mail: 60 });
/** A step's channel to its limit key: an e-mail step ("out") counts against the e-mails a day. */
const LIMIT_OF: Record<string, string> = { out: "mail" };

/** The day of a time in a time zone, "YYYY-MM-DD". */
export function dayIn(zone: string): (t: Date | string) => string {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: zone });
  return t => f.format(new Date(t));
}
/** The day `n` days after `day` ("YYYY-MM-DD"). */
export function dayAfter(day: string, n: number) {
  return new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
}

/** When the next step can go: ten minutes from now inside the sending hours, "Today" from their start before them, "Tomorrow" from their
 * start after them. Read on the clock of the hours' time zone, not the browser's. */
export function sendTime({ start, end, zone }: { start: string; end: string; zone: string }, now: Date = new Date()) {
  const clock = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }),
    mins = (v: string) => +v.slice(0, 2) * 60 + +v.slice(3, 5),
    m = Math.max(mins(clock.format(now)) + 10, mins(start)),
    late = m > mins(end),
    day = late ? "Tomorrow" : "Today",
    t = late ? start : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return { day, t, l: `${day} ${t}` };
}

export type StepRecord = { ch?: string; on?: string; dry?: boolean; failed?: unknown; already?: unknown; by?: string };
export type Run = { steps?: Record<string, StepRecord>; stopped?: unknown; accepted?: boolean };
export type Sequence = { id: string; state?: string; rules?: boolean[]; steps: Array<{ d?: number; cond?: unknown }> };

/** The first day from `day` on which the sequence sends: Monday for a weekend day, unless its rule "Weekdays only" (rules[1]) is off. */
export function sendDay(s: Pick<Sequence, "rules">, day: string) {
  const late = [1, 0, 0, 0, 0, 0, 2][new Date(day).getUTCDay()];
  return late && s.rules?.[1] !== false ? dayAfter(day, late) : day;
}

/** The next step of a person and its day; null when they are stopped, done, held by a failed step, or wait for an acceptance.
 * @param from the first day something can still go: today, or tomorrow once the sending hours are over */
export function nextStep(s: Sequence, r: Run | undefined, zone: string, now: Date = new Date(), from?: string) {
  const dayOf = dayIn(zone),
    first = from ?? dayOf(now),
    done = r?.steps ?? {},
    step = s.steps.findIndex((_, k) => !done[k]);
  if (r?.stopped || (s.state && s.state !== "active") || Object.values(done).some(x => x?.failed)) return null;
  if (step < 0 || (s.steps[step].cond && r?.accepted !== true)) return null;
  const before = done[step - 1],
    at = step === 0 || !before?.on ? first : dayAfter(dayOf(before.on), Number(s.steps[step].d) || 0);
  return { step, day: sendDay(s, at < first ? first : at) };
}

/** A step that left for real: a dry run, a failure and a step that was already sent elsewhere did not. */
const left = (x: StepRecord | undefined) => x?.dry === false && !x.failed && !x.already;
/** How many steps went for real in each of the last weeks of seven days, the newest last. */
export function sentByWeek(runs: Record<string, Run>, now = Date.now(), weeks = 8): number[] {
  const by: number[] = Array(weeks).fill(0);
  for (const r of Object.values(runs))
    for (const x of Object.values(r?.steps ?? {})) {
      const back = left(x) ? Math.floor((now - Date.parse(x.on ?? "")) / (7 * 864e5)) : -1;
      if (back >= 0 && back < weeks) by[weeks - 1 - back]++;
    }
  return by;
}
/** For each step: the people it was sent to, and the people who replied after it (their last step). */
export function stepCounts(s: Sequence, runs: Record<string, Run>): { sent: number; replied: number }[] {
  const all = Object.values(runs),
    went = (r: Run, i: number) => !!r.steps?.[i] && !r.steps[i].failed;
  return s.steps.map((_, i) => ({
    sent: all.filter(r => left(r.steps?.[i])).length,
    replied: all.filter(r => r.stopped === "replied" && went(r, i) && !s.steps.some((_, k) => k > i && went(r, k)))
      .length
  }));
}
/**
 * @param zone the time zone of the sending hours (words.ts APPSENDING.zone)
 * @param from the first day something can still go (nextStep)
 * @returns days: the 7 days before today, today and the 6 after, labels the same as "22 Dec"; sent and due: one count per day (due is
 *   0 before today); used: today's sends by limit key; sent30: the steps sent in the 30 days to today; dry30: the dry runs
 *   of the same days, which sent nothing
 */
export function figuresOf(
  {
    list,
    enrolled,
    runs
  }: { list: Sequence[]; enrolled: Record<string, string[]>; runs: Record<string, Record<string, Run>> },
  zone: string,
  now: Date = new Date(),
  from?: string
): {
  days: string[];
  labels: string[];
  sent: number[];
  due: number[];
  used: Record<string, number>;
  sent30: number;
  dry30: number;
} {
  const dayOf = dayIn(zone),
    today = dayOf(now),
    days = Array.from({ length: 14 }, (_, i) => dayAfter(today, i - 7)),
    sent = days.map(() => 0),
    due = days.map(() => 0),
    used = Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0])),
    from30 = dayAfter(today, -29);
  let sent30 = 0,
    dry30 = 0;
  for (const s of list) {
    const mine = runs[s.id] ?? {};
    for (const r of Object.values(mine))
      for (const x of Object.values(r?.steps ?? {})) {
        if (!x || x.failed || !Number.isFinite(Date.parse(x.on ?? ""))) continue;
        const d = dayOf(x.on ?? ""),
          i = days.indexOf(d);
        const real = left(x),
          in30 = d >= from30 && d <= today;
        if (real && i >= 0 && i < 7) sent[i] += 1;
        if (real && in30) sent30 += 1;
        if (x.dry === true && in30) dry30 += 1;
        const claimed = x.by === "timer" && x.dry !== true && x.dry !== false;
        if (d === today && (real || claimed)) used[LIMIT_OF[x.ch ?? ""] ?? x.ch ?? ""] += 1;
      }
    for (const person of enrolled[s.id] ?? []) {
      const next = nextStep(s, mine[person], zone, now, from),
        i = next ? days.indexOf(next.day) : -1;
      if (i >= 7) due[i] += 1;
    }
  }
  const labels = days.map(d =>
    new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
  );
  return { days, labels, sent, due, used, sent30, dry30 };
}

/** The steps that really went out, of the people of one sequence. */
export const sentSteps = (runs: { [person: string]: { steps?: Record<string, StepRecord> } } = {}) =>
  Object.values(runs).flatMap(r => Object.values(r.steps || {}).filter(x => x?.dry === false)).length;
