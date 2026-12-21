// Checks that the decision model (public/app/ui/decide.js) ends a role still open ("to today") at the year of its date,
// never at a year written in the engine. No browser, no network.
// The date is the one the caller gives for the call (ctx.now: a Date, "YYYY-MM-DD" or a year), else the clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AppDecide, start } from "./decide.js";

start();
const D = AppDecide;

test('that the decision model (public/app/ui/decide.js) ends a role still open ("to today") at the year of its date,', t => {
  /** @param {boolean} ok @param {string} label @param {unknown} [got] */
  const say = (ok, label, got) =>
    assert.ok(ok, String(label) + (got === undefined ? "" : " -> " + JSON.stringify(got)));

  const open = { positions: [{ title: "Contract manager", from: 2020, to: null, description: "Rail contracts." }] };

  const closed = { positions: [{ title: "Contract manager", from: 2015, to: 2019, description: "Rail contracts." }] };

  const total = { kind: "calc", measure: "total" };

  const years = { kind: "calc", measure: "years", groups: [{ words: ["contract"] }], join: "and" };

  const MAR27 = new Date(2027, 2, 15, 12),
    DEC26 = new Date(2026, 11, 9, 12),
    JAN27 = new Date(2027, 0, 15, 12);

  say(
    D.part(total, open, { now: MAR27 }).v === 7,
    "caller date 15 March 2027: an open role from 2020 counts 7 years",
    D.part(total, open, { now: MAR27 }).v
  );

  say(
    D.part(total, open, { now: DEC26 }).v === 6,
    "caller date 9 December 2026: an open role from 2020 counts 6 years",
    D.part(total, open, { now: DEC26 }).v
  );

  say(
    D.part(total, closed, { now: MAR27 }).v === 4 && D.part(total, closed, { now: DEC26 }).v === 4,
    "a closed role 2015 to 2019 counts 4 years at both dates",
    [D.part(total, closed, { now: MAR27 }).v, D.part(total, closed, { now: DEC26 }).v]
  );

  say(
    D.part(years, open, { now: "2027-03-15" }).v === 7 && D.part(years, open, { now: 2026 }).v === 6,
    "the date as text (2027-03-15) or as a year (2026), on a years part",
    [D.part(years, open, { now: "2027-03-15" }).v, D.part(years, open, { now: 2026 }).v]
  );

  say(
    D.crit(
      {
        id: "c",
        type: "nice",
        parts: [
          {
            ...total,
            steps: [
              { at: 0, s: 0 },
              { at: 7, s: 10 }
            ]
          }
        ]
      },
      open,
      { now: MAR27 }
    ).score === 10 &&
      D.crit(
        {
          id: "c",
          type: "nice",
          parts: [
            {
              ...total,
              steps: [
                { at: 0, s: 0 },
                { at: 7, s: 10 }
              ]
            }
          ]
        },
        open,
        { now: DEC26 }
      ).score === 0,
    "crit reads the caller date: 7 years reach the step of 7 in March 2027 only"
  );

  const need = [
    {
      id: "n",
      type: "nice",
      w: 10,
      parts: [
        {
          ...total,
          steps: [
            { at: 0, s: 0 },
            { at: 7, s: 10 }
          ]
        }
      ]
    }
  ];

  say(
    D.match(need, open, { now: MAR27 }).score === 100 && D.match(need, open, { now: DEC26 }).score === 0,
    "match reads the caller date",
    [D.match(need, open, { now: MAR27 }).score, D.match(need, open, { now: DEC26 }).score]
  );

  say(
    D.profile(open, { now: MAR27 }).total === 7 && D.profile(open, { now: DEC26 }).total === 6,
    "profile reads the caller date",
    [D.profile(open, { now: MAR27 }).total, D.profile(open, { now: DEC26 }).total]
  );

  /** fn's answer with the clock at d (node:test's own clock: new Date() and Date.now() read it)
      @template T @param {Date} d @param {() => T} fn @returns {T} */
  const atClock = (d, fn) => {
    t.mock.timers.enable({ apis: ["Date"], now: d.getTime() });
    try {
      return fn();
    } finally {
      t.mock.timers.reset();
    }
  };

  say(
    atClock(MAR27, () => D.part(total, open).v) === 7,
    "clock 15 March 2027, no caller date: an open role from 2020 counts 7 years",
    atClock(MAR27, () => D.part(total, open).v)
  );

  say(
    atClock(JAN27, () => D.part(total, open, {}).v) === 7,
    "clock 15 January 2027, empty context: 7 years",
    atClock(JAN27, () => D.part(total, open, {}).v)
  );

  say(
    atClock(DEC26, () => D.part(total, open).v) === 6,
    "clock 9 December 2026: 6 years",
    atClock(DEC26, () => D.part(total, open).v)
  );

  say(
    atClock(MAR27, () => D.part(total, closed).v) === 4 && atClock(DEC26, () => D.part(total, closed).v) === 4,
    "clock at both dates: the closed role counts 4 years"
  );

  say(
    atClock(MAR27, () => D.part(total, open, { now: DEC26 }).v) === 6,
    "clock 2027 but caller date 9 December 2026: the caller wins (6 years)",
    atClock(MAR27, () => D.part(total, open, { now: DEC26 }).v)
  );

  say(
    atClock(MAR27, () => D.part(total, open, { now: "soon" }).v) === 7 &&
      atClock(MAR27, () => D.part(total, open, { now: new Date(NaN) }).v) === 7,
    'a caller date that is no date ("soon", an invalid Date): the clock (7 years)'
  );

  /** @param {number | string} now a year, or a date written as text */
  const at = now => D.part(total, open, { now }).v;

  say(at(2027.5) === 7, "2027.5 gives the year 2027: 7 years", at(2027.5));

  const clockGives = atClock(MAR27, () => D.part(total, open).v);

  const junk = [
    ["0", 0],
    ["-5", -5],
    ["1e6", 1e6],
    ['"12345"', "12345"],
    ['"9 Dec 2026"', "9 Dec 2026"],
    ["true", true],
    ["an object", { y: 2027 }],
    ["NaN", NaN],
    ["Infinity", Infinity],
    ["1899", 1899],
    ["2201", 2201]
  ];

  junk.forEach(([l, v]) => {
    const got = atClock(MAR27, () => D.part(total, open, { now: v }).v);
    say(got === clockGives && got === 7, `${l} is no year: the clock's year (clock 2027, 7 years)`, got);
  });

  say(at("2027") === 7 && at("2027-01-15") === 7, '"2027" and "2027-01-15" give 7 years', [
    at("2027"),
    at("2027-01-15")
  ]);

  say(
    atClock(MAR27, () => D.part(total, open, { now: 1900 }).v) === 0.5 &&
      atClock(MAR27, () => D.part(total, open, { now: 2200 }).v) === 180,
    "1900 and 2200 are used as given (0.5 and 180 years for a role open since 2020)",
    atClock(MAR27, () => [D.part(total, open, { now: 1900 }).v, D.part(total, open, { now: 2200 }).v])
  );
});
