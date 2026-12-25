/* The contract tests of a connector kind, run on one connector. Used by `pnpm run test:connector <kind> <name>`
   (scripts/test-connector.ts) and by server/connectors/contract-tests/<kind>.test.ts.

   runContract(kind, name) -> [{ test, ok, detail }] in this order:
     loads           index.mjs loads through the registry (label, every required function)
     <function>      each function of the contract (the optional ones when present) answers the contract's shape;
                     a failure names the function and the expected shape
     not-found       a function with an unknown id throws ConnectorError "not-found"
     private-part    no answer carries a person's protected part (gender, birth date, age, ...: server/connectors/protected.ts)
                     ConnectorError "not-connected" passes where the function's contract words name it and the connector
                     does not claim to be connected (off: true, or connect.test({}) answers no "connected")
     connect-test    connect.test({}) answers { state: "connected" } or { state: "failed", reason }
     connect-window  connect-window.js is beside index.mjs ("connect-window: missing" otherwise)
     window-calls    the window names no route but /api/v3/connections/<kind>/<name>/
     section-values  (people-search) search() answers people for one value of each of the seven sections of lists.ts
     page-text       (people-search) search() refuses a page text it never named with ConnectorError invalid, never reads it as page 1
     inputs-lint     no input shape of the contract has a protected field (server/connectors/lint-inputs.ts) */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { loadConnector, contractOf } from "../registry.ts";
import peopleSearch from "../contracts/people-search.ts";
import { shapeText, firstIssue } from "../shape.ts";
import { protectedPaths } from "../protected.ts";
import { connectTestOutput } from "../contracts/_shapes.ts";
import { ROOT } from "../../settings/load.ts";
import { faultOf } from "../../app/db/database.ts";
import { lintContractInputs } from "../lint-inputs.ts";

export const LISTS_FILE = path.join(ROOT, "public/app/ui/lists.ts");
/** A page text no people-search connector names (the test page-text). */
export const PAGE_TEXT = "page-never-named";

/** The first value of each section of the kept page file lists.ts: { ind: { label, value }, ... }. */
export function sectionFirstValues(sections: readonly string[], file = LISTS_FILE) {
  const ctx: {
    window: { O01LISTS?: { [section: string]: { label?: string; values?: { v?: string }[] } } };
  } = {
    window: {}
  };
  vm.runInNewContext(readFileSync(file, "utf8"), ctx, { filename: file });
  return Object.fromEntries(
    sections.map(s => {
      const L = ctx.window.O01LISTS?.[s];
      /* of the places a country: a service may have no filter for the list's first, a continent */
      const first = L?.values?.find(v => v.v === "Belgium") ?? L?.values?.[0];
      return [s, { label: L?.label ?? s, value: first?.v ?? null }];
    })
  );
}

/** Whether a function that threw e passes: not-connected is the contract's own answer of a connector that is off or has no
    key, where the function's words name it (the e-mail kind's send()); it passes when the connector does not claim to be
    connected, and fails when it does. */
export function passesNotConnected(
  e: { code?: unknown; message?: unknown } | null | undefined,
  spec: { words?: string } | null | undefined,
  claimsConnected: boolean
) {
  return e?.code === "not-connected" && /\bnot-connected\b/.test(spec?.words ?? "") && !claimsConnected;
}

export async function runContract(kind: string, name: string) {
  const results: { test: string; ok: boolean; detail: string }[] = [];
  const add = (test: string, ok: boolean, detail = "") => {
    results.push({ test, ok, detail });
    if (!ok && failedFns) failedFns.add(test);
  };
  let failedFns: Set<string> | null = null;
  let loaded;
  try {
    /* an empty environment and no key: a key or an address in the shell never makes the contract run call a live service */
    loaded = await loadConnector(kind, name, { env: {}, key: null });
    add("loads", true);
  } catch (e) {
    add("loads", false, faultOf(e).message);
    return results;
  }
  const c = loaded.connector;
  const contract = await contractOf(kind);
  const answers: [string, unknown][] = [];
  failedFns = new Set();
  /* connect.test({}) once, before the functions: its answer is checked as connect-test below, and it says whether the
     connector claims to be connected (an "off" connector, off: true, never claims it) */
  let tested: { out?: { state?: string }; err?: unknown } | null = null;
  if (typeof c.connect?.test === "function") {
    try {
      tested = { out: await c.connect.test({}) };
    } catch (e) {
      tested = { err: e };
    }
  }
  const claimsConnected = c.off !== true && tested?.out?.state === "connected";
  /* the functions that answered not-connected where their contract allows it, and the functions built on their answer */
  const notConnected = new Set<string>();
  for (const [fn, spec] of Object.entries(contract.functions)) {
    if (typeof c[fn] !== "function") {
      if (spec.required) add(fn, false, `${fn}() is missing; expected a function answering ${shapeText(spec.output)}`);
      continue;
    }
    if (spec.from && notConnected.has(spec.from)) {
      notConnected.add(fn);
      add(fn, true, `${fn}() not run: ${spec.from}() answered not-connected`);
      continue;
    }
    if (spec.from && failedFns.has(spec.from)) {
      add(fn, false, `${fn}() not run: its input is built from the answer of ${spec.from}(), which failed`);
      continue;
    }
    let input;
    try {
      input = typeof spec.example === "function" ? await spec.example(c) : spec.example;
    } catch (e) {
      add(fn, false, `the input of ${fn}() is built from another answer, which failed: ${faultOf(e).message}`);
      continue;
    }
    let out;
    try {
      out = await c[fn](input);
    } catch (e) {
      const fault = faultOf(e);
      if (passesNotConnected(fault, spec, claimsConnected)) {
        notConnected.add(fn);
        add(fn, true, `${fn}() answered not-connected: the connector is off or not connected`);
        continue;
      }
      add(
        fn,
        false,
        `${fn}() threw ${fault.code ? fault.code + ": " : ""}${fault.message ?? e}; expected an answer ${shapeText(spec.output)}${fault.code === "not-connected" && claimsConnected ? " (connect.test() answers connected)" : ""}`
      );
      continue;
    }
    const p = spec.output.safeParse(out);
    if (!p.success)
      add(fn, false, `${fn}() answered a wrong shape: expected ${shapeText(spec.output)}; ${firstIssue(p.error)}`);
    else add(fn, true);
    answers.push([fn, out]);
    if (spec.missing) {
      try {
        await c[fn](spec.missing);
        add(
          "not-found",
          false,
          `${fn}(${JSON.stringify(spec.missing)}) answered; expected it to throw ConnectorError "not-found"`
        );
      } catch (e) {
        const fault = faultOf(e);
        add(
          "not-found",
          fault.code === "not-found",
          fault.code === "not-found"
            ? ""
            : `${fn}() threw ${fault.code ?? fault.name ?? "an error"}; expected ConnectorError "not-found"`
        );
      }
    }
  }
  const leaks = answers.flatMap(([fn, out]) => protectedPaths(out).map(p => `${fn}() answered ${p}`));
  add(
    "private-part",
    leaks.length === 0,
    leaks.length ? `${leaks.join("; ")}: no connector keeps a person's gender, birth date or age` : ""
  );

  if (!tested)
    add(
      "connect-test",
      false,
      'connect.test() is missing; expected { state: "connected" } or { state: "failed", reason }'
    );
  else if (tested.err) add("connect-test", false, `connect.test() threw ${faultOf(tested.err).message ?? tested.err}`);
  else {
    const r = connectTestOutput.safeParse(tested.out);
    add(
      "connect-test",
      r.success,
      r.success
        ? ""
        : `connect.test() answered a wrong shape: expected ${shapeText(connectTestOutput)}; ${firstIssue(r.error)}`
    );
  }

  const win = path.join(loaded.dir, "connect-window.js");
  if (!existsSync(win)) {
    add("connect-window", false, "connect-window: missing");
    add("window-calls", false, "no window to read");
  } else {
    add("connect-window", true);
    const own = `/api/v3/connections/${kind}/${name}/`;
    const src = readFileSync(win, "utf8");
    const routes = [...src.matchAll(/\/api\/[A-Za-z0-9_./${}-]*/g)].map(m => m[0]).filter(r => !r.startsWith(own));
    add(
      "window-calls",
      routes.length === 0,
      routes.length
        ? `window-calls: the window calls ${[...new Set(routes)].join(", ")}; a window may call only ${own}* (through the kit's call())`
        : ""
    );
  }

  if (kind === "people-search" && failedFns.has("search"))
    add("section-values", false, "section-values not run: search() failed above");
  else if (kind === "people-search") {
    const { SECTIONS } = await import("../contracts/people-search.ts");
    const firsts = sectionFirstValues(SECTIONS);
    const refused = [];
    for (const s of SECTIONS) {
      const { label, value } = firsts[s];
      if (!value) {
        refused.push(`section ${s} (${label}) has no value in lists.ts`);
        continue;
      }
      try {
        const out = await c.search({ sections: { [s]: [value] } });
        const ok = contract.functions.search.output.safeParse(out);
        if (!ok.success || !out.people.length)
          refused.push(`section ${s} (${label}): search() answered no people for "${value}"`);
      } catch (e) {
        refused.push(`section ${s} (${label}): search() refused "${value}": ${faultOf(e).message ?? e}`);
      }
    }
    add("section-values", refused.length === 0, refused.join("; "));
  }
  if (kind === "people-search" && failedFns.has("search"))
    add("page-text", false, "page-text not run: search() failed above");
  else if (kind === "people-search") {
    let why = "";
    try {
      await c.search({ ...peopleSearch.functions.search.example, page: PAGE_TEXT });
      why = `search() answered a page for "${PAGE_TEXT}", a page text it never named: expected ConnectorError invalid`;
    } catch (e) {
      const fault = faultOf(e);
      if (fault.code !== "invalid")
        why = `search() refused "${PAGE_TEXT}" with ${fault.code ?? "an error"}: expected ConnectorError invalid`;
    }
    add("page-text", !why, why);
  }

  const lint = lintContractInputs(kind, contract);
  add("inputs-lint", lint.length === 0, lint.join("; "));
  return results;
}
