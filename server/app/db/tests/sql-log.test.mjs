/* Which statements write a [sql] line (server/app/db/sql-log.mjs): a failed or slow one always, every other one only with
   MOONSHINE_SQL_LOG=1. All are counted either way.
   Run: node --test server/app/db/tests/sql-log.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import { noteStatement, statementCount, withRequestScope, SLOW_MS } from "../sql-log.mjs";

/** The lines three statements write (a quick one, a slow one, a failed one), with the setting at `value`.
 * @param {import("node:test").TestContext} t @param {string} value */
function linesWith(t, value) {
  const before = process.env.MOONSHINE_SQL_LOG;
  t.after(() => {
    if (before === undefined) delete process.env.MOONSHINE_SQL_LOG;
    else process.env.MOONSHINE_SQL_LOG = before;
  });
  process.env.MOONSHINE_SQL_LOG = value;
  const log = t.mock.method(console, "log", () => {});
  withRequestScope("r1", () => {
    noteStatement("select 1", 1);
    noteStatement("select 2", SLOW_MS);
    noteStatement("select 3", 1, "error:42P01");
    assert.equal(statementCount(), 3, "every statement is counted");
  });
  const lines = log.mock.calls.map(c => c.arguments.join(" "));
  log.mock.restore();
  return lines;
}
const SLOW = "[sql] req=r1 n=2 ms=500.0 ok select 2";
const FAILED = "[sql] req=r1 n=3 ms=1.0 error:42P01 select 3";

test("by default only the slow and the failed statements are logged", t => {
  assert.deepEqual(linesWith(t, ""), [SLOW, FAILED]);
});

test("with MOONSHINE_SQL_LOG=1 every statement is logged", t => {
  assert.deepEqual(linesWith(t, "1"), ["[sql] req=r1 n=1 ms=1.0 ok select 1", SLOW, FAILED]);
});
