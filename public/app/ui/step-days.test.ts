/* The day a person reached each step of a need. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Person } from "../../../src/screen-types.ts";
import { reached, selectedOn } from "./step-days.ts";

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
