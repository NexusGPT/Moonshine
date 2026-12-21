/* The counters of scripts/check-code-rules.mjs, on small invented texts, and the baseline that only shrinks. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { RULES, countAll } from "./check-code-rules.mjs";
import { compare } from "./lib/ratchet.mjs";

const rule = id => RULES.find(r => r.id === id);
const one = (id, text, file) => rule(id).count(text, file);

test("no-casts: `as X` in TypeScript and JSDoc casts in JavaScript count; `as const` and renamed imports do not", () => {
  assert.equal(one("no-casts", "const a = b as Person;\nconst c = d as const;", "x.ts"), 1);
  assert.equal(one("no-casts", 'import { a as b } from "./x";\nexport { c as d };', "x.mts"), 0);
  assert.equal(one("no-casts", "const p = /** @type {Person} */ (raw);", "x.mjs"), 1);
  assert.equal(one("no-casts", "/** @type {Person} */\nconst p = make();", "x.mjs"), 0);
});

test("no-any and no-ts-ignore count each use; the probes folder is exempt from no-ts-ignore", () => {
  assert.equal(one("no-any", "function f(v: any): any[] {}\n/** @param {*} v */", "x.ts"), 3);
  assert.equal(one("no-ts-ignore", "// @ts-ignore\n// @ts-expect-error why", "x.ts"), 2);
  assert.equal(rule("no-ts-ignore").applies("src/contracts/probes/type-probe.ts"), false);
});

test("route-body-parsed counts the bodies a route reads without a schema", () => {
  const route = "server/app/routes/v3/x.mjs";
  assert.equal(rule("route-body-parsed").applies(route), true);
  assert.equal(one("route-body-parsed", "const b = (await ctx.readJson()) || {};", route), 1);
  assert.equal(one("route-body-parsed", "const b = Body.parse(await ctx.readJson());", route), 0);
  assert.equal(
    one("route-body-parsed", "const b = await bodyOf(ctx, Body);", route),
    0,
    "bodyOf reads the body itself"
  );
  assert.equal(
    one(
      "route-body-parsed",
      "let b;\ntry {\n  b = await ctx.readJson();\n} catch (e) {}\nconst p = parseActionInput(action, b);",
      route
    ),
    0
  );
  assert.equal(
    one("route-body-parsed", 'const b = await ctx.readJson();\nif (!b.x) ctx.fail("invalid", "x");', route),
    1
  );
});

test("the screen rules count globals, synchronous requests and raw HTML", () => {
  const screen = "public/app/ui/x.js";
  assert.equal(one("window-globals", "window.A = 1; window.B = window.B || {}; if (window.C === 1) {}", screen), 2);
  assert.equal(one("sync-requests", 'x.open("GET", "/api/v3/crm", false); y.open("GET", u);', screen), 1);
  assert.equal(
    one("raw-html", 'el.innerHTML = s; el.insertAdjacentHTML("afterend", h); if (el.innerHTML == "") {}', screen),
    2
  );
});

test("file-lines counts the lines past 800; plain-comments reads labels in comments only", () => {
  assert.equal(one("file-lines", "x\n".repeat(805), "x.mjs"), 6);
  assert.equal(one("plain-comments", '/* empty-states r3: the card */ const s = "style C";', "x.mjs"), 1);
});

test("compare: a count over its allowance grew, under it shrank, a new file allows 0", () => {
  const counts = countAll(["a.mjs", "b.mjs"], f => (f === "a.mjs" ? "// @ts-ignore\n// @ts-ignore" : "// @ts-ignore"));
  const { grew, shrank } = compare(counts, { "no-ts-ignore": { "a.mjs": 3 } });
  assert.deepEqual(grew, [["no-ts-ignore", "b.mjs", 1, 0]]);
  assert.deepEqual(shrank, [["no-ts-ignore", "a.mjs", 2, 3]]);
});
