/* The output-format check of the direct runner: the part of JSON Schema a step's input.schema.json and
   output.schema.json use (docs/ai-steps.md). The app has no JSON Schema library, so this is the subset, written here:
     type (one name or a list), enum, const, properties, required, additionalProperties (false or a format),
     items, minItems, maxItems, minLength, maxLength, pattern, minimum, maximum, anyOf, oneOf (read as anyOf), allOf.
   Other words (description, title, $schema, default, examples, ...) are notes and check nothing.

   schemaIssues(value, schema) -> ["<place>: <what is wrong>", ...]   [] when the value is in the format */

const TOP = "(the answer)";

function typeOf(/** @type {unknown} */ v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (Number.isInteger(v)) return "integer";
  return typeof v;
}
const isType = (/** @type {unknown} */ v, /** @type {unknown} */ t) =>
  t === "number" ? typeof v === "number" && Number.isFinite(v) : typeOf(v) === t;
const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) => JSON.stringify(a) === JSON.stringify(b);

/** @param {unknown} x @returns {x is { [key: string]: unknown }} */
const isObj = x => typeof x === "object" && x !== null && !Array.isArray(x);

function check(
  /** @type {unknown} */ v,
  /** @type {unknown} */ s,
  /** @type {string[]} */ at,
  /** @type {string[]} */ out
) {
  if (!isObj(s)) return;
  const where = at.length ? at.join(".") : TOP;
  const add = (/** @type {string} */ words) => out.push(`${where}: ${words}`);
  if (s.type !== undefined) {
    const types = [s.type].flat();
    if (!types.some((/** @type {unknown} */ t) => isType(v, t))) {
      add(`must be ${types.join(" or ")}`);
      return;
    }
  }
  if (s.const !== undefined && !same(v, s.const)) add(`must be ${JSON.stringify(s.const)}`);
  if (Array.isArray(s.enum) && !s.enum.some((/** @type {unknown} */ e) => same(e, v)))
    add(`must be one of ${JSON.stringify(s.enum)}`);
  if (typeof v === "string") {
    const n = [...v].length;
    if (typeof s.minLength === "number" && n < s.minLength) add(`at least ${s.minLength} characters`);
    if (typeof s.maxLength === "number" && n > s.maxLength) add(`at most ${s.maxLength} characters`);
    if (typeof s.pattern === "string" && !new RegExp(s.pattern, "u").test(v)) add(`must match ${s.pattern}`);
  }
  if (typeof v === "number") {
    if (typeof s.minimum === "number" && v < s.minimum) add(`at least ${s.minimum}`);
    if (typeof s.maximum === "number" && v > s.maximum) add(`at most ${s.maximum}`);
  }
  if (Array.isArray(v)) {
    if (typeof s.minItems === "number" && v.length < s.minItems)
      add(`at least ${s.minItems} item${s.minItems === 1 ? "" : "s"}`);
    if (typeof s.maxItems === "number" && v.length > s.maxItems)
      add(`at most ${s.maxItems} item${s.maxItems === 1 ? "" : "s"}`);
    if (s.items && typeof s.items === "object") v.forEach((x, i) => check(x, s.items, [...at, String(i)], out));
  }
  if (isObj(v)) {
    const props = isObj(s.properties) ? s.properties : {};
    for (const k of Array.isArray(s.required) ? s.required : [])
      if (!Object.hasOwn(v, k)) out.push(`${[...at, k].join(".")}: is required`);
    for (const [k, x] of Object.entries(v)) {
      if (Object.hasOwn(props, k)) check(x, props[k], [...at, k], out);
      else if (s.additionalProperties === false) out.push(`${[...at, k].join(".")}: is not allowed`);
      else if (s.additionalProperties && typeof s.additionalProperties === "object")
        check(x, s.additionalProperties, [...at, k], out);
    }
  }
  const any = s.anyOf ?? s.oneOf;
  if (Array.isArray(any) && !any.some((/** @type {unknown} */ f) => schemaIssues(v, f).length === 0))
    add(`matches none of its ${any.length} forms`);
  if (Array.isArray(s.allOf)) for (const f of s.allOf) check(v, f, at, out);
}

export function schemaIssues(/** @type {unknown} */ value, /** @type {unknown} */ schema) {
  /** @type {string[]} */
  const out = [];
  check(value, schema, [], out);
  return out;
}
