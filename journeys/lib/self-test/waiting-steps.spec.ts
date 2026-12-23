/* Self-test: the "needs the runner part L<k>" assertions of the journey tests, read from journeys/specs/*.spec.ts
   at run time and evaluated against this test's own fixture `app` (the same object a journey gets). It prints one
   line per step: the step id, then each part it asks for with the type the journey's own expression finds.
   Must PASS: every part this runner builds (L1, L2, L4, L5, L6, L8) is a function; L7 and L9 are functions exactly
   when the running server offers its test opening (GET /api/test-hooks); L3 (the sign-in) is listed, not checked. */

import { test, expect, step } from "../journey.ts";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { REPO } from "../repo-copy.ts";

function waitingSteps() {
  const dir = path.join(REPO, "journeys", "specs");
  const rows: { id: string; asks: { expr: string; part: string }[] }[] = [];
  for (const f of readdirSync(dir)
    .filter(x => x.endsWith(".spec.ts"))
    .sort()) {
    const text = readFileSync(path.join(dir, f), "utf8");
    const starts = [...text.matchAll(/await step\("(J\d+#\d+)"/g)].map(m => ({ id: m[1], at: m.index }));
    for (let i = 0; i < starts.length; i += 1) {
      const body = text.slice(starts[i].at, starts[i + 1]?.at ?? text.length);
      const asks = [...body.matchAll(/expect\(typeof ([A-Za-z_.?]+),[^\n]*needs the runner part (L\d)/g)].map(m => ({
        expr: m[1],
        part: m[2]
      }));
      if (asks.length) rows.push({ id: starts[i].id, asks });
    }
  }
  return rows;
}

const typeOf = (app, expr) => {
  let v = { app };
  for (const k of expr.replace(/\?/g, "").split(".")) v = v == null ? undefined : v[k];
  return typeof v;
};

test("self-test: the runner parts the journey tests ask for", async ({ app }) => {
  const offered = await (async () => {
    try {
      const r = await fetch(`${app.url}/api/test-hooks`);
      return r.ok ? await r.json() : {};
    } catch {
      return {};
    }
  })();
  const rows = waitingSteps();
  await step("SELF#1", "reads the steps that ask for a runner part", async () => {
    expect(rows.length, "self-test: the journey tests hold steps that ask for a runner part").toBeGreaterThan(0);
  });
  await step("SELF#2", "evaluates each step's own expression against the fixture app", async () => {
    const wrong: string[] = [];
    for (const r of rows) {
      const seen = r.asks.map(a => ({ ...a, type: typeOf(app, a.expr) }));
      console.log(`${r.id}\t${seen.map(a => `${a.part} ${a.expr}=${a.type}`).join("; ")}`);
      for (const a of seen) {
        // L7: app.clock.set also moves the page's clock, so it is there whenever a page is; runJob only with the server's opening
        const want =
          a.part === "L3"
            ? null
            : a.part === "L7"
              ? /\.set$/.test(a.expr) || offered.clock === true
                ? "function"
                : "undefined"
              : a.part === "L9"
                ? offered.journal === true
                  ? "function"
                  : "undefined"
                : "function";
        if (want && a.type !== want) wrong.push(`${r.id} ${a.part} ${a.expr}: ${a.type}, expected ${want}`);
      }
    }
    const mine = rows.filter(r => r.asks.some(a => a.part !== "L3"));
    console.log(
      `waiting steps: ${rows.length} steps ask for a runner part; ${mine.length} ask for a part other than L3; server opening: clock ${offered.clock === true}, journal ${offered.journal === true}`
    );
    expect(wrong, "self-test: every part the steps ask for is there (L7, L9: as the server offers)").toEqual([]);
  });
});
