/* The Sequences overview's figures from x.sequences (public/app/ui/sequence-figures.ts), by the sequences job's rules.
   Invented data only. Run: node --test public/app/ui/sequence-figures.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITS as JOB_LIMITS } from "../../../server/app/schedule/sequences.ts";
import { stepDue } from "../../../server/app/schedule/when.ts";
import { isWeekday } from "../../../server/app/usecases/campaigns/clock.ts";
import {
  dayAfter,
  dayIn,
  figuresOf,
  LIMITS,
  nextStep,
  sendDay,
  sendTime,
  sentByWeek,
  stepCounts
} from "./sequence-figures.ts";

const step = (day: string, ch: string = "msg", more: object = { dry: true }) => ({
  ch,
  at: "09:00",
  on: `${day}T08:00:00.000Z`,
  by: "timer",
  ...more
});
const sent = (day: string) => step(day, "msg", { dry: false });
const ZONE = "Europe/Brussels";
const NOW = new Date("2026-12-22T10:00:00Z"); /* 11:00 in Brussels, Tuesday 22 December */

test("the screen's limits a day are the job's", () => {
  assert.deepEqual({ ...LIMITS }, JOB_LIMITS);
});

test("a skipped step counts nowhere, and the next one falls due as usual", () => {
  const skipped = step("2026-12-22", "out", { dry: false, skipped: "opted out of e-mail in the CRM" }),
    s1 = { id: "s1", steps: [{ d: 0 }, { d: 2 }] },
    runs = { p1: { steps: { 0: skipped } }, p2: { steps: { 0: { ...skipped, on: "2026-12-20T08:00:00.000Z" } } } };
  const f = figuresOf({ list: [s1], enrolled: { s1: ["p1", "p2"] }, runs: { s1: runs } }, ZONE, NOW);
  assert.deepEqual([f.sent30, f.dry30, f.used.mail, f.sent.every(n => n === 0)], [0, 0, 0, true]);
  assert.deepEqual(f.due.slice(7), [1, 0, 1, 0, 0, 0, 0]);
  assert.deepEqual(stepCounts(s1, { p1: { ...runs.p1, stopped: "replied" } })[0], { sent: 0, replied: 0 });
});

test("a day is a day of the zone given", () => {
  assert.equal(dayIn(ZONE)("2026-12-21T23:30:00Z"), "2026-12-22");
  assert.equal(dayIn("America/New_York")("2026-12-22T04:30:00Z"), "2026-12-21");
  assert.equal(dayIn("Asia/Tokyo")("2026-12-21T15:30:00Z"), "2026-12-22");
  assert.equal(dayAfter("2026-12-30", 3), "2027-01-02");
});

test("sent: the steps that went on each of the 7 days before today; due: step 1 at once, a later step d days after the one before, an overdue step today", () => {
  const doc = {
    list: [
      { id: "s1", steps: [{ d: 0 }, { d: 4 }, { d: 7 }] },
      { id: "s2", steps: [{ d: 0 }, { d: 2, cond: "accepted" }] }
    ],
    enrolled: { s1: ["p1", "p2", "p3", "p4", "p5"], s2: ["q1"] },
    runs: {
      s1: {
        p1: { steps: { 0: sent("2026-12-20") } } /* went on the 20th; step 2 due 4 days later, the 24th */,
        p2: { steps: { 0: sent("2026-12-15") } } /* step 2 was due the 19th: overdue, it goes today */,
        p4: { steps: { 0: sent("2026-12-18") }, stopped: "replied" } /* nothing due */,
        p5: { steps: { 0: step("2026-12-10"), 1: step("2026-12-14", "out") } } /* step 3 due the 21st: today */,
        gone: { steps: { 0: sent("2026-12-21"), 1: step("2026-12-21", "msg", { dry: true, failed: "refused" }) } }
      },
      s2: { q1: { steps: { 0: sent("2026-12-21") } } } /* step 2 waits for the invitation: no day */
    }
  };
  const F = figuresOf(doc, ZONE, NOW);
  assert.equal(F.days[0], "2026-12-15");
  assert.equal(F.days[7], "2026-12-22");
  assert.equal(F.days[13], "2026-12-28");
  /* 15, 16, 17, 18, 19, 20, 21: p2 on the 15th, p4 on the 18th, p1 on the 20th, gone and q1 on the 21st (the failed one not) */
  assert.deepEqual(F.sent.slice(0, 7), [1, 0, 0, 1, 0, 1, 2]);
  /* today: p2 (overdue), p3 (step 1, no record), p5 (due the 21st); the 24th: p1 */
  assert.deepEqual(F.due.slice(7), [3, 0, 1, 0, 0, 0, 0]);
  assert.deepEqual(F.due.slice(0, 7), [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(F.sent30, 5, "the 30 days to today: p1, p2, p4, gone and q1; the failed one not");
  assert.equal(F.dry30, 2, "the two dry runs of p5 are counted apart: they sent nothing");
});

test("today's use of the limits: real sends and the timer's claims not answered yet, by limit key; dry runs and failures count nothing", () => {
  const today = "2026-12-22";
  const doc = {
    list: [{ id: "s1", steps: [{ d: 0 }, { d: 1 }] }],
    enrolled: { s1: [] },
    runs: {
      s1: {
        a: { steps: { 0: step(today, "inv", { dry: false }) } },
        b: { steps: { 0: step(today, "out", { dry: false }) } },
        c: { steps: { 0: step(today, "msg", {}) } } /* claimed, no answer yet */,
        d: { steps: { 0: step(today, "msg", { dry: true }) } },
        e: { steps: { 0: step(today, "inm", { dry: false, failed: "refused" }) } },
        f: { steps: { 0: step("2026-12-21", "inv", { dry: false }) } }
      }
    }
  };
  assert.deepEqual(figuresOf(doc, ZONE, NOW).used, { inv: 1, msg: 1, inm: 0, mail: 1 });
});

test("the counts of a step are read from the runs, never worked out from the number of people", () => {
  const s = { id: "s1", steps: [{ d: 0 }, { d: 4 }, { d: 7 }] };
  const runs = {
    p1: { steps: { 0: sent("2026-12-15"), 1: sent("2026-12-19") }, stopped: "replied" },
    p2: { steps: { 0: sent("2026-12-15") }, stopped: "replied" },
    p3: {
      steps: {
        0: step("2026-12-16") /* a dry run: nothing was sent */,
        1: step("2026-12-20", "msg", { failed: "refused" })
      }
    },
    p4: { steps: {}, stopped: "replied" }
  };
  assert.deepEqual(stepCounts(s, runs), [
    { sent: 2, replied: 1 },
    { sent: 1, replied: 1 },
    { sent: 0, replied: 0 }
  ]);
});

test("the next step is planned from the person's last step, never in the past; a paused sequence plans nothing", () => {
  const s = { id: "s1", steps: [{ d: 0 }, { d: 4 }, { d: 2, cond: "accepted" }] };
  assert.deepEqual(nextStep(s, undefined, ZONE, NOW), { step: 0, day: "2026-12-22" });
  assert.deepEqual(nextStep(s, { steps: { 0: step("2026-12-20") } }, ZONE, NOW), { step: 1, day: "2026-12-24" });
  assert.deepEqual(nextStep(s, { steps: { 0: step("2026-12-10") } }, ZONE, NOW), { step: 1, day: "2026-12-22" });
  assert.equal(nextStep(s, { steps: { 0: step("2026-12-10"), 1: step("2026-12-14") } }, ZONE, NOW), null);
  assert.equal(nextStep({ ...s, state: "paused" }, undefined, ZONE, NOW), null);
});

test("a planned day is the day the job sends: a weekend day moves to Monday, unless the rule Weekdays only is off", () => {
  const HOURS = { start: "08:00", end: "18:00", time_zone: ZONE };
  for (const rules of [undefined, [true, true, true, false], [true, false, true, false]])
    for (let k = 0; k < 7; k++)
      for (const run of [undefined, { steps: { 0: step("2026-12-21") } }, { steps: { 0: step("2026-12-01") } }]) {
        const s = { id: "s1", state: "active", rules, steps: [{ d: 0 }, { d: 5 }] },
          today = dayAfter("2026-12-22", k);
        /* the first day, noon by noon, on which the job finds the step due */
        let day = today;
        const noon = () => new Date(`${day}T11:00:00Z`);
        while ((rules?.[1] !== false && !isWeekday(noon(), ZONE)) || stepDue(s, run, noon(), HOURS) == null)
          day = dayAfter(day, 1);
        assert.equal(nextStep(s, run, ZONE, new Date(`${today}T11:00:00Z`))?.day, day);
      }
  assert.equal(sendDay({}, "2026-12-26"), "2026-12-28", "Saturday");
  assert.equal(sendDay({}, "2026-12-27"), "2026-12-28", "Sunday");
  assert.equal(sendDay({ rules: [true, false] }, "2026-12-26"), "2026-12-26", "every day");
});

test("on a Friday after the sending hours, what is due goes on Monday, in the figures too", () => {
  const late = new Date("2026-12-25T18:00:00Z"),
    s = { id: "s1", steps: [{ d: 0 }] };
  assert.equal(nextStep(s, undefined, ZONE, late, "2026-12-26")?.day, "2026-12-28");
  const F = figuresOf({ list: [s], enrolled: { s1: ["p1"] }, runs: {} }, ZONE, late, "2026-12-26");
  assert.deepEqual(F.due.slice(7), [0, 0, 0, 1, 0, 0, 0]);
});

test("a person whose step failed has no next step: the job holds them", () => {
  const s = { id: "s1", steps: [{ d: 0 }, { d: 1 }] };
  assert.equal(nextStep(s, { steps: { 0: step("2026-12-20", "msg", { failed: "refused" }) } }, ZONE, NOW), null);
});

test("the next step goes in what is left of the sending hours, else tomorrow, on the clock of their zone", () => {
  const hours = { start: "08:00", end: "18:00", zone: "Europe/Brussels" },
    at = (utc: string) => sendTime(hours, new Date(`2026-12-22T${utc}Z`)).l;
  assert.equal(at("05:00"), "Today 08:00");
  assert.equal(at("13:42"), "Today 14:52");
  assert.equal(at("16:50"), "Today 18:00");
  assert.equal(at("16:51"), "Tomorrow 08:00");
});

test("sent by week: the steps that went for real, the newest week last; a dry run, a failure and an older step count nothing", () => {
  const runs = {
    a: { steps: { 0: sent("2026-12-21"), 1: sent("2026-12-10") } },
    b: { steps: { 0: step("2026-12-21"), 1: step("2026-12-21", "msg", { dry: false, failed: "refused" }) } },
    c: { steps: { 0: sent("2026-09-01") } }
  };
  assert.deepEqual(sentByWeek(runs, NOW.getTime(), 3), [0, 1, 1]);
});
