/* The figures of the Sequences overview, read from x.sequences itself: the steps that went on each of the seven days before
   today, the steps due today and on each of the six days after, and today's sends against the team's limits a day.
   The rules are the sequences job's (server/app/schedule/sequences.mjs and when.mjs): a day is a day of the sending hours' time zone;
   step 1 is due at once, a later step its d days after the step before; a step that waits for an accepted invitation (cond)
   has no day yet; a stopped person has nothing due, and a step overdue goes today. A limit counts the real sends of the day
   (dry: false, not failed, not already sent) and the claims of the timer not answered yet, by the Team screen's limit key. */

/** The Team screen's limits a day until the team saves its own (server/app/schedule/sequences.mjs LIMITS). */
export const LIMITS = Object.freeze({ inv: 20, msg: 40, inm: 25, mail: 60 });
/** A step's channel to its limit key: an e-mail step ("out") counts against the e-mails a day. @type {Record<string, string>} */
const LIMIT_OF = { out: "mail" };

/** The day of a time in a time zone, "YYYY-MM-DD". @param {string} zone @returns {(t: Date | string) => string} */
export function dayIn(zone) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: zone });
  return t => f.format(new Date(t));
}
/** The day `n` days after `day` ("YYYY-MM-DD"). @param {string} day @param {number} n */
export function dayAfter(day, n) {
  return new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
}

/**
 * @typedef {{ ch?: string, on?: string, dry?: boolean, failed?: unknown, already?: unknown, by?: string }} StepRecord
 * @typedef {{ steps?: Record<string, StepRecord>, stopped?: unknown, accepted?: boolean }} Run
 * @typedef {{ id: string, steps: Array<{ d?: number, cond?: unknown }> }} Sequence
 * @param {{ list: Sequence[], enrolled: Record<string, string[]>, runs: Record<string, Record<string, Run>> }} doc
 * @param {string} zone the time zone of the sending hours (words.js APPSENDING.zone)
 * @param {Date} [now]
 * @returns {{ days: string[], labels: string[], sent: number[], due: number[], used: Record<string, number>, sent30: number }}
 *   days: the 7 days before today, today and the 6 after, labels the same as "22 Dec"; sent and due: one count per day (due is
 *   0 before today); used: today's sends by limit key; sent30: the steps that went in the 30 days to today
 */
export function figuresOf({ list, enrolled, runs }, zone, now = new Date()) {
  const dayOf = dayIn(zone),
    today = dayOf(now),
    days = Array.from({ length: 14 }, (_, i) => dayAfter(today, i - 7)),
    sent = days.map(() => 0),
    due = days.map(() => 0),
    used = Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0])),
    from30 = dayAfter(today, -29);
  let sent30 = 0;
  for (const s of list) {
    const mine = runs[s.id] ?? {};
    for (const r of Object.values(mine))
      for (const x of Object.values(r?.steps ?? {})) {
        if (!x || x.failed || !Number.isFinite(Date.parse(x.on ?? ""))) continue;
        const d = dayOf(x.on ?? ""),
          i = days.indexOf(d);
        if (i >= 0 && i < 7) sent[i] += 1;
        if (d >= from30 && d <= today) sent30 += 1;
        const real = x.dry === false && !x.already,
          claimed = x.by === "timer" && x.dry !== true && x.dry !== false;
        if (d === today && (real || claimed)) used[LIMIT_OF[x.ch ?? ""] ?? x.ch ?? ""] += 1;
      }
    for (const person of enrolled[s.id] ?? []) {
      const r = mine[person] ?? {},
        done = r.steps ?? {};
      if (r.stopped) continue;
      const next = s.steps.findIndex((_, k) => !done[k]);
      if (next < 0 || (s.steps[next].cond && r.accepted !== true)) continue;
      const before = done[next - 1],
        at = next === 0 || !before?.on ? today : dayAfter(dayOf(before.on), Number(s.steps[next].d) || 0),
        i = days.indexOf(at < today ? today : at);
      if (i >= 7) due[i] += 1;
    }
  }
  const labels = days.map(d =>
    new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
  );
  return { days, labels, sent, due, used, sent30 };
}
