/* The SQL statements, counted per request, and their log lines.

   A statement that fails or takes SLOW_MS or longer always writes its line; every other one
   only with MOONSHINE_SQL_LOG=1 (server/env.ts).

   The router opens a request scope (`withRequestScope`); every statement the database
   module runs inside it is counted and logged with the request id, so "one statement per
   screen read" is readable two ways: the `[sql]` lines of that request id (MOONSHINE_SQL_LOG=1), and the
   `x-app-sql` header the router sets on the answer.

   The line carries the statement TEXT only, never its parameter values (they hold
   people's data). Outside a request scope (a background job) the id reads "-". */

import { AsyncLocalStorage } from "node:async_hooks";

const scope: AsyncLocalStorage<{ requestId: string; statements: number }> = new AsyncLocalStorage();
const MAX_TEXT = 200;
export const SLOW_MS = 500;

/** Run `fn` with a fresh statement counter bound to `requestId`. */
export function withRequestScope<T>(requestId: string, fn: () => T) {
  return scope.run({ requestId, statements: 0 }, fn);
}

/** Statements run so far in the current request scope (0 outside one). */
export function statementCount() {
  return scope.getStore()?.statements ?? 0;
}

const oneLine = (text: string) => {
  const flat = String(text).replace(/\s+/g, " ").trim();
  return flat.length > MAX_TEXT ? `${flat.slice(0, MAX_TEXT)}…` : flat;
};

/** Count one statement and write its log line, when it is due. `outcome` is "ok" or the error code. */
export function noteStatement(text: string, ms: number, outcome = "ok") {
  const store = scope.getStore();
  if (store) store.statements += 1;
  if (outcome === "ok" && ms < SLOW_MS && process.env.MOONSHINE_SQL_LOG !== "1") return;
  const id = store?.requestId ?? "-";
  const n = store?.statements ?? 0;
  console.log(`[sql] req=${id} n=${n} ms=${ms.toFixed(1)} ${outcome} ${oneLine(text)}`);
}
