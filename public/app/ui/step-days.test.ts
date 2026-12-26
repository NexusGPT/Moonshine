/* The day a person reached each step of a need. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Person } from "../../../src/screen-types.ts";
import { interviewedThisWeek, reached, selectedOn, withReply } from "./step-days.ts";

const day = (d: number) => new Date(Date.UTC(2026, 11, d));
const iso = (d: number) => day(d).toISOString();

test("each step keeps the first day it was reached, for each need apart", () => {
  const p: Pick<Person, "o01on"> = {};
  reached(p, "7", 1, day(1));
  reached(p, "7", 3, day(4));
  reached(p, "7", 3, day(9));
  reached(p, "8", 2, day(5));
  assert.deepEqual(p.o01on, { "7": { 1: iso(1), 3: iso(4) }, "8": { 2: iso(5) } });
});

test("a step back forgets the later days, and keeps the earlier ones", () => {
  const p: Pick<Person, "o01on"> = {};
  reached(p, "7", 1, day(1));
  reached(p, "7", 4, day(2));
  reached(p, "7", 1, day(3));
  assert.deepEqual(p.o01on, { "7": { 1: iso(1) } });
  reached(p, "7", 4, day(6));
  assert.deepEqual(p.o01on, { "7": { 1: iso(1), 4: iso(6) } });
});

test("a person counts as selected on the day they were, not on the day a search found them", () => {
  const p: Pick<Person, "o01on"> = {},
    found = { s: 0, at: iso(1) };
  assert.equal(selectedOn(p, "7", found), "", "found only");
  reached(p, "7", 1, day(20));
  reached(p, "7", 2, day(22));
  assert.equal(selectedOn(p, "7", found), iso(20));
  assert.equal(selectedOn(p, "8", { s: 1, at: iso(3) }), iso(3), "added before the days were kept");
  assert.equal(selectedOn(p, "8"), "");
});

test("a reply moves a person up to Replied, unless their step was set by hand after it", () => {
  const at = day(5).getTime();
  assert.equal(withReply(0, undefined, undefined), 0, "no reply: nothing moves");
  assert.equal(withReply(0, undefined, at), 3);
  assert.equal(withReply(2, iso(4), at), 3, "contacted, then they replied");
  assert.equal(withReply(1, iso(6), at), 1, "put back to Selected after the reply: it stays");
  assert.equal(withReply(4, iso(4), at), 4, "a reply never moves anyone back");
  assert.equal(withReply(0, undefined, Number.NaN), 3, "a reply with no time still counts");
  assert.equal(withReply(1, iso(6), Number.NaN), 1, "a step set by hand wins over a reply with no time");
});

test("the interviews of a week are those that came since its Monday, for that need", () => {
  const at = (when: string, step = 4) => ({ o01on: { "7": { 1: "2026-12-01T08:00:00Z", [step]: when } } }),
    now = new Date("2026-12-23T12:00:00Z"); /* a Wednesday */
  const people = [
    at("2026-12-21T08:00:00Z"),
    at("2026-12-20T23:30:00Z") /* Monday already, in Brussels */,
    at("2026-12-20T20:00:00Z"),
    at("2026-12-22T08:00:00Z", 5),
    {}
  ];
  assert.equal(interviewedThisWeek(people, "7", "Europe/Brussels", now), 3);
  assert.equal(interviewedThisWeek(people, "8", "Europe/Brussels", now), 0);
});
