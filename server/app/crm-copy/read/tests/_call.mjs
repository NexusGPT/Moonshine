/* Shared pieces of the read tests (the file name starts with "_": not a test file): the route caller, the shapes file, the speed rule. */

import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import os from "node:os";
import { ApiError } from "../../../router.mjs";
import { faultOf } from "../../../db/database.mjs";

/** @import { Ctx, Route } from "../../../router.mjs" */

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(here, "../../..");
const REPO = path.resolve(APP, "../..");
const shapes = JSON.parse(fs.readFileSync(path.join(REPO, "journeys/seed-drives/fixtures/copy-shapes.json"), "utf8"));
/** The keys of each shape. @type {Record<string, string[]>} */
export const SHAPES = shapes;
/** @type {{ windowDays: number, filledState: number, levelFromZ: [string, number | null][] }} */
export const RULE_SHAPE = shapes.relationshipRule;
export { ApiError };
export const BASE = "/api/v3/copy";

/** @type {unknown} */
let loadErr = null;
const M = await import(pathToFileURL(path.join(APP, "routes/v3/crm-copy.mjs")).href).catch(e => {
  loadErr = e;
  return null;
});
export const copyRoutes = () => {
  if (!M) throw new Error("routes/v3/crm-copy.mjs is missing: " + faultOf(loadErr).message);
  return M;
};
/** @param {string} method @param {string} p */
export const route = (method, p) =>
  copyRoutes().routes.find((/** @type {Route} */ r) => r.method === method && r.path === p);

/** @type {import("node:http").IncomingHttpHeaders} */
export const PERSON = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented" };
/** One route call the way the router makes it: a fresh ctx; `body` for POST; `query` as a string "a=b&c=d" for GET.
    The answer is what the page reads; a test reads it as the JSON it is.
    @param {import("../../../db/database.mjs").Database} db @param {string} method @param {string} p
    @param {{ headers?: import("node:http").IncomingHttpHeaders, body?: unknown, query?: string }} [request] */
export async function call(db, method, p, { headers = PERSON, body = {}, query = "" } = {}) {
  const r = route(method, p);
  if (!r) throw new Error(`no route ${method} ${p}`);
  const req = Object.assign(new IncomingMessage(new Socket()), { method, headers });
  /** @type {Ctx} */
  const ctx = {
    req,
    url: new URL(`http://x${p}${query ? "?" + query : ""}`),
    res: new ServerResponse(req),
    requestId: "t",
    twin: false,
    params: {},
    query: new URLSearchParams(query),
    db,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  };
  return r.handler(ctx);
}
/** @param {() => unknown} fn */
export const refused = async fn => {
  try {
    await fn();
  } catch (e) {
    return e instanceof ApiError ? `${e.code}:${e.field ?? ""}` : "other:" + faultOf(e).message;
  }
  return "answered";
};

/** The keys of an object, sorted, with the optional ones ("name?") of a shape removed unless present.
    @param {import("node:assert").strict} assert @param {object} obj @param {string} shapeName @param {string} [label] */
export function assertShape(assert, obj, shapeName, label = shapeName) {
  const want = SHAPES[shapeName];
  if (!want) throw new Error(`no shape ${shapeName}`);
  const required = want.filter(k => !k.endsWith("?")),
    optional = want.filter(k => k.endsWith("?")).map(k => k.slice(0, -1));
  const keys = Object.keys(obj);
  for (const k of required) assert.ok(keys.includes(k), `${label}: the key "${k}" is missing (has ${keys.join(", ")})`);
  for (const k of keys)
    assert.ok(required.includes(k) || optional.includes(k), `${label}: the key "${k}" is not in the shape`);
}

/** The text of an answer, for the "never in an answer" scans. @param {unknown} v */
export const textOf = v => JSON.stringify(v);
/** Every key at any depth. @param {unknown} v @param {Set<string>} [out] @returns {Set<string>} */
export function allKeys(v, out = new Set()) {
  if (Array.isArray(v)) v.forEach(x => allKeys(x, out));
  else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      out.add(k);
      allKeys(x, out);
    }
  return out;
}

/** 20 calls; the slowest but one, in ms. @param {() => unknown} fn @param {number} [n] */
export async function timed(fn, n = 20) {
  const ms = [];
  for (let i = 0; i < n; i++) {
    const t = performance.now();
    await fn();
    ms.push(performance.now() - t);
  }
  ms.sort((a, b) => a - b);
  return { p19: ms[n - 2], best: ms[0], worst: ms[n - 1] };
}

const TIMINGS = process.env.COPY_READ_TIMINGS || null;
/** Prints "route · ms · limit · load". The limits were measured on one machine, so a miss is only reported.
    With MOONSHINE_SPEED_STRICT=1 it fails when the time is over THREE times the limit, or over the limit at a load of 15 or less. */
const STRICT = process.env.MOONSHINE_SPEED_STRICT === "1";
/** @param {import("node:assert").strict} assert @param {string} label @param {number} ms @param {number} limit */
export function checkSpeed(assert, label, ms, limit) {
  const load = os.loadavg()[0];
  const verdict = ms <= limit ? "within" : load > 15 ? "REPORTED (over the limit, machine busy)" : "OVER";
  const line = `SPEED ${label}: ${ms.toFixed(1)} ms (limit ${limit} ms) at load ${load.toFixed(1)} -> ${verdict}`;
  process.stderr.write(line + "\n");
  if (TIMINGS) fs.appendFileSync(TIMINGS, line + "\n");
  if (!STRICT) return;
  assert.ok(
    ms <= limit * 3,
    `${label} took ${ms.toFixed(1)} ms, over three times its limit of ${limit} ms (load ${load.toFixed(1)})`
  );
  if (load <= 15)
    assert.ok(
      ms <= limit,
      `${label} took ${ms.toFixed(1)} ms, over its limit of ${limit} ms (load ${load.toFixed(1)})`
    );
}
