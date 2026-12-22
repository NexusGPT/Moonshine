/* A zod shape written in plain words, for the failure line of a contract test:
   "{ items: array of { id: text, title: text, ... }, next: text or null }". */

/** @import { z } from "zod" */
/** What this reads of a zod schema, every kind's fields together (zod's own type names only what all kinds share).
    @typedef {{ format?: string | null, _zod: { def: { type: string, values?: unknown[], entries?: Record<string, string | number>,
      element?: Shape, valueType?: Shape, innerType?: Shape, in?: Shape, out?: Shape, options?: readonly Shape[],
      shape?: Record<string, Shape> } } }} Shape */

/** @param {Shape | undefined} schema @param {number} [depth] @returns {string} */
export function shapeText(schema, depth = 0) {
  const d = schema?._zod?.def;
  if (!d) return "anything";
  const t = d.type;
  const inner = (/** @type {Shape | undefined} */ s) => shapeText(s, depth + 1);
  switch (t) {
    case "string":
      return "text";
    case "number":
      return schema.format === "safeint" || schema.format === "int32" ? "whole number" : "number";
    case "boolean":
      return "true or false";
    case "null":
      return "null";
    case "undefined":
      return "nothing";
    case "any":
    case "unknown":
      return "anything";
    case "literal":
      return (d.values ?? []).map(v => JSON.stringify(v)).join(" or ");
    case "enum":
      return Object.values(d.entries ?? {})
        .map(v => JSON.stringify(v))
        .join(" or ");
    case "array":
      return `array of ${inner(d.element)}`;
    case "record":
      return `map of text to ${inner(d.valueType)}`;
    case "nullable":
      return `${inner(d.innerType)} or null`;
    case "optional":
      return `${inner(d.innerType)} (optional)`;
    case "default":
      return inner(d.innerType);
    /* A preprocess is a pipe from a transform into the schema; a transform is a pipe from the schema into a transform. */
    case "pipe":
      return inner(d.in?._zod.def.type === "transform" ? d.out : d.in);
    case "union":
      return (d.options ?? []).map(inner).join(" | ");
    case "function":
      return "function";
    case "object": {
      if (depth > 2) return "{ … }";
      return `{ ${Object.entries(d.shape ?? {})
        .map(([k, v]) => `${k}: ${inner(v)}`)
        .join(", ")} }`;
    }
    default:
      return t;
  }
}

/** The first problem of a failed parse, as "path: message". */
export function firstIssue(/** @type {z.ZodError} */ error) {
  const i = error.issues[0];
  return `${i.path.length ? i.path.join(".") : "(the answer)"}: ${i.message}`;
}
