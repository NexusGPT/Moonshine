/* A small JSON Schema checker for the AI step formats (ai-steps/<step>/*.schema.json), no dependency.
   It knows the keywords those formats use (KEYWORDS) and nothing more: an unknown keyword, an unknown type or format,
   or a $ref to nothing is a fault of the format by name, never passed in silence.

   schemaFaults(schema) -> ["<path>: <fault>"]   the format itself
   validate(value, schema) -> ["<path>: <fault>"]   the value against the format (throws when the format has a fault) */

import { isDeepStrictEqual } from "node:util";

const NOTES = ["$schema", "$id", "$comment", "title", "description", "examples", "default"];
export const KEYWORDS = new Set([
  ...NOTES,
  "$defs",
  "definitions",
  "$ref",
  "type",
  "enum",
  "const",
  "properties",
  "required",
  "additionalProperties",
  "items",
  "prefixItems",
  "minItems",
  "maxItems",
  "uniqueItems",
  "minLength",
  "maxLength",
  "pattern",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "anyOf",
  "oneOf",
  "allOf",
  "format"
]);
/** A format. The keywords are typed for the checker; schemaFaults reads a format as outside data and vets each one first. */
/** @typedef {boolean | { [keyword: string]: unknown, $ref?: string, type?: string | string[], enum?: unknown[], const?: unknown, properties?: { [name: string]: Schema }, required?: string[], additionalProperties?: Schema, items?: Schema, prefixItems?: Schema[], minItems?: number, maxItems?: number, uniqueItems?: boolean, minLength?: number, maxLength?: number, pattern?: string, minimum?: number, maximum?: number, exclusiveMinimum?: number, exclusiveMaximum?: number, anyOf?: Schema[], oneOf?: Schema[], allOf?: Schema[], format?: string }} Schema */
/** @type {Set<unknown>} */
const TYPES = new Set(["string", "number", "integer", "boolean", "null", "array", "object"]);
/** @type {{ [format: string]: (s: string) => boolean }} */
const FORMATS = {
  date: s => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return false;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }
};
/** @type {{ [format: string]: string }} */
const FORMAT_WORDS = { date: "a date (YYYY-MM-DD)" };

const where = (/** @type {string[]} */ at) => (at.length ? at.join(".") : "(root)");
/**
 * @param {unknown} s
 * @returns {s is Schema}
 */
const isSchema = s => typeof s === "boolean" || (!!s && typeof s === "object" && !Array.isArray(s));
const isNum = (/** @type {unknown} */ n) => typeof n === "number" && Number.isFinite(n);
const isCount = (/** @type {unknown} */ n) => typeof n === "number" && Number.isInteger(n) && n >= 0;

/**
 * @param {unknown} root
 * @param {unknown} ref
 * @returns {Schema | undefined}
 */
function resolve(root, ref) {
  if (typeof ref !== "string" || !ref.startsWith("#")) return undefined;
  /** @type {unknown} */
  let node = root;
  for (const part of ref.slice(1).split("/").filter(Boolean)) {
    const key = decodeURIComponent(part).replace(/~1/g, "/").replace(/~0/g, "~");
    if (!node || typeof node !== "object" || !(key in node)) return undefined;
    node = Reflect.get(node, key);
  }
  return isSchema(node) ? node : undefined;
}

/**
 * The faults of a format: unknown keywords, types and formats, keywords of a wrong shape, a $ref to nothing.
 * @param {unknown} schema
 * @param {unknown} root
 * @param {string[]} at
 * @returns {string[]}
 */
export function schemaFaults(schema, root = schema, at = []) {
  /** @type {string[]} */
  const out = [];
  const f = (/** @type {string} */ m) => out.push(`${where(at)}: ${m}`);
  if (typeof schema === "boolean") return out;
  if (!isSchema(schema)) return [`${where(at)}: is not a JSON Schema (an object or true/false)`];
  const sub = (/** @type {unknown} */ s, /** @type {string[]} */ p) =>
    out.push(...schemaFaults(s, root, [...at, ...p]));
  for (const [k, v] of Object.entries(schema)) {
    if (!KEYWORDS.has(k)) {
      f(`the keyword ${k} is not known to the checker`);
      continue;
    }
    switch (k) {
      case "type":
        for (const t of [v].flat()) if (!TYPES.has(t)) f(`type ${t} is not a JSON Schema type`);
        break;
      case "enum":
        if (!Array.isArray(v) || !v.length) f("enum is not a list of values");
        break;
      case "required":
        if (!Array.isArray(v) || v.some(n => typeof n !== "string")) f("required is not a list of names");
        break;
      case "properties":
      case "$defs":
      case "definitions":
        if (!v || typeof v !== "object" || Array.isArray(v)) f(`${k} is not an object`);
        else for (const [n, s] of Object.entries(v)) sub(s, [k, n]);
        break;
      case "additionalProperties":
        sub(v, [k]);
        break;
      case "items":
        if (Array.isArray(v)) f("items as a list (draft-07 tuples) is not known to the checker: write prefixItems");
        else sub(v, [k]);
        break;
      case "prefixItems":
      case "anyOf":
      case "oneOf":
      case "allOf":
        if (!Array.isArray(v) || !v.length) f(`${k} is not a list of formats`);
        else v.forEach((s, i) => sub(s, [k, String(i)]));
        break;
      case "minItems":
      case "maxItems":
      case "minLength":
      case "maxLength":
        if (!isCount(v)) f(`${k} is not a whole number`);
        break;
      case "minimum":
      case "maximum":
      case "exclusiveMinimum":
      case "exclusiveMaximum":
        if (!isNum(v)) f(`${k} is not a number`);
        break;
      case "uniqueItems":
        if (typeof v !== "boolean") f("uniqueItems is not true or false");
        break;
      case "pattern":
        try {
          new RegExp(v, "u");
        } catch {
          f(`pattern ${v} is not a regular expression`);
        }
        break;
      case "format":
        if (!(v in FORMATS)) f(`format ${v} is not known to the checker`);
        break;
      case "$ref":
        if (!resolve(root, v)) f(`$ref ${v} points at nothing`);
        break;
      default:
        break; /* the notes, const */
    }
  }
  return out;
}

const typeOf = (/** @type {unknown} */ v) =>
  v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;
const fits = (/** @type {unknown} */ v, /** @type {string} */ t) =>
  t === "number" ? typeof v === "number" : typeOf(v) === t;

/**
 * @param {unknown} v
 * @param {Schema | undefined} s
 * @param {Schema | undefined} root
 * @param {string[]} at
 * @returns {string[]}
 */
function check(v, s, root, at) {
  /** @type {string[]} */
  const out = [];
  const f = (/** @type {string} */ m) => out.push(`${where(at)}: ${m}`);
  if (s === true) return out;
  if (s === false) return [`${where(at)}: is past what the format allows`];
  if (s === undefined) return [`${where(at)}: the format points at nothing`];
  if (s.$ref !== undefined) out.push(...check(v, resolve(root, s.$ref), root, at));
  if (s.type !== undefined) {
    const ts = [s.type].flat();
    if (!ts.some(t => fits(v, t))) {
      f(`is ${typeOf(v)}, the format wants ${ts.join(" or ")}`);
      return out;
    }
  }
  if (s.enum !== undefined && !s.enum.some(e => isDeepStrictEqual(e, v)))
    f(`is ${JSON.stringify(v)}, not one of ${JSON.stringify(s.enum)}`);
  if ("const" in s && !isDeepStrictEqual(s.const, v))
    f(`is ${JSON.stringify(v)}, the format wants ${JSON.stringify(s.const)}`);
  if (typeof v === "string") {
    const len = [...v].length;
    if (s.minLength !== undefined && len < s.minLength)
      f(`is ${len} characters long, the format wants at least ${s.minLength}`);
    if (s.maxLength !== undefined && len > s.maxLength)
      f(`is ${len} characters long, the format wants at most ${s.maxLength}`);
    if (s.pattern !== undefined && !new RegExp(s.pattern, "u").test(v)) f(`does not match the pattern ${s.pattern}`);
    if (s.format !== undefined && !FORMATS[s.format](v)) f(`is not ${FORMAT_WORDS[s.format]}`);
  }
  if (typeof v === "number") {
    if (s.minimum !== undefined && v < s.minimum) f(`is ${v}, the format wants at least ${s.minimum}`);
    if (s.maximum !== undefined && v > s.maximum) f(`is ${v}, the format wants at most ${s.maximum}`);
    if (s.exclusiveMinimum !== undefined && v <= s.exclusiveMinimum)
      f(`is ${v}, the format wants more than ${s.exclusiveMinimum}`);
    if (s.exclusiveMaximum !== undefined && v >= s.exclusiveMaximum)
      f(`is ${v}, the format wants less than ${s.exclusiveMaximum}`);
  }
  if (Array.isArray(v)) {
    if (s.minItems !== undefined && v.length < s.minItems)
      f(`has ${v.length} items, the format wants at least ${s.minItems}`);
    if (s.maxItems !== undefined && v.length > s.maxItems)
      f(`has ${v.length} items, the format wants at most ${s.maxItems}`);
    if (s.uniqueItems) {
      outer: for (let i = 0; i < v.length; i++)
        for (let j = i + 1; j < v.length; j++)
          if (isDeepStrictEqual(v[i], v[j])) {
            f(`items ${i} and ${j} are the same`);
            break outer;
          }
    }
    const pre = s.prefixItems ?? [];
    v.forEach((item, i) => {
      if (i < pre.length) out.push(...check(item, pre[i], root, [...at, String(i)]));
      else if (s.items === false) out.push(`${where([...at, String(i)])}: is past the last item the format allows`);
      else if (s.items !== undefined) out.push(...check(item, s.items, root, [...at, String(i)]));
    });
  }
  if (v && typeof v === "object" && !Array.isArray(v)) {
    for (const n of s.required ?? []) if (!(n in v)) f(`required ${n} is missing`);
    const props = s.properties ?? {};
    for (const [k, item] of Object.entries(v)) {
      if (k in props) out.push(...check(item, props[k], root, [...at, k]));
      else if (s.additionalProperties === false) out.push(`${where([...at, k])}: is not a property of the format`);
      else if (s.additionalProperties !== undefined) out.push(...check(item, s.additionalProperties, root, [...at, k]));
    }
  }
  for (const x of s.allOf ?? []) out.push(...check(v, x, root, at));
  if (s.anyOf && !s.anyOf.some(x => !check(v, x, root, at).length)) f("matches none of the anyOf formats");
  if (s.oneOf) {
    const n = s.oneOf.filter(x => !check(v, x, root, at).length).length;
    if (n === 0) f("matches none of the oneOf formats");
    else if (n > 1) f(`matches ${n} of the oneOf formats, the format wants exactly one`);
  }
  return out;
}

/** The faults of a value against a format, as "<path>: <fault>"; throws when the format itself has a fault. */
/**
 * @param {unknown} value
 * @param {Schema} schema
 */
export function validate(value, schema) {
  const faults = schemaFaults(schema);
  if (faults.length) throw new Error(`the format has a fault: ${faults.join("; ")}`);
  return check(value, schema, schema, []);
}
