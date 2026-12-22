#!/usr/bin/env node
/* The protected-attribute lint: no input format of an AI step and no search or score input carries a person's
   age, gender, origin, religion, health or family situation (server/connectors/protected.mjs).

   node server/connectors/lint-inputs.mjs <folder> [<folder> ...]
     reads every *.schema.json under the folders (property names, at any depth; in an output.schema.json a protected
     name passes only as a closed list of fixed words, see lintJsonSchema) and the input shapes of the nine
     connector contracts (a subfolder whose name ends in "planted", a planted breach, is read only when named);
     prints one line per protected field found ("<file>: <path>") and exits 1, or prints
     "lint-inputs: ok, <n> schema files and 9 contracts read" and exits 0. */

import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
/** @import { JsonNode } from "./protected.mjs" */
import { z } from "zod";
import { isProtectedKey, isPictureKey } from "./protected.mjs";
import { KINDS } from "./kinds.mjs";

/* A closed list of fixed words (enum or const of strings only): such a field cannot carry a person's age, birth date,
   picture or any free value; in an output format it names a kind of thing ("origin": "stated" | "assumed"). */
const closedWords = (/** @type {JsonNode} */ s) => {
  if (!s || typeof s !== "object" || Array.isArray(s)) return false;
  if (s.type !== undefined && s.type !== "string") return false;
  const vals = "const" in s ? [s.const] : s.enum;
  return (
    Array.isArray(vals) &&
    vals.length > 0 &&
    vals.every(x => typeof x === "string") &&
    Object.keys(s).every(k => ["type", "enum", "const", "description", "title"].includes(k))
  );
};

/* Protected property names of a JSON schema, as dotted paths. An input format ({ output: false }, the default) may not
   name one at all. An output format ({ output: true }) may name one only as a closed list of fixed words; an open
   field (a string, a number, a date, an object) of that name is still flagged, as is a required name with no closed list. */
/** @param {JsonNode} schema @param {string[]} [at] @returns {string[]} */
export function lintJsonSchema(schema, at = [], { output = false, pictures = false } = {}) {
  /** @type {string[]} */
  const out = [];
  const opts = { output, pictures };
  const hit = (/** @type {string} */ p) => isProtectedKey(p) || (pictures && isPictureKey(p));
  if (Array.isArray(schema)) schema.forEach((s, i) => out.push(...lintJsonSchema(s, [...at, String(i)], opts)));
  else if (schema && typeof schema === "object") {
    const allowed = new Set(
      output && schema.properties && typeof schema.properties === "object"
        ? Object.entries(schema.properties)
            .filter(([p, sub]) => isProtectedKey(p) && closedWords(sub))
            .map(([p]) => p)
        : []
    );
    for (const [k, v] of Object.entries(schema)) {
      if (k === "properties" && v && typeof v === "object") {
        for (const [p, sub] of Object.entries(v)) {
          if (hit(p) && !allowed.has(p)) out.push([...at, p].join("."));
          out.push(...lintJsonSchema(sub, [...at, p], opts));
        }
      } else if (k === "required" && Array.isArray(v)) {
        for (const p of v)
          if (typeof p === "string" && hit(p) && !allowed.has(p) && !out.includes([...at, p].join(".")))
            out.push([...at, p].join("."));
      } else out.push(...lintJsonSchema(v, at, opts));
    }
  }
  return [...new Set(out)];
}

/* Protected field names of a zod shape (objects, arrays, unions, optionals), as dotted paths. */
/** @param {z.core.$ZodType} schema @param {string[]} [at] @returns {string[]} */
export function lintZod(schema, at = []) {
  const { core } = z;
  if (schema instanceof core.$ZodObject)
    return Object.entries(schema._zod.def.shape).flatMap(([k, v]) => [
      ...(isProtectedKey(k) ? [[...at, k].join(".")] : []),
      ...lintZod(v, [...at, k])
    ]);
  if (schema instanceof core.$ZodArray) return lintZod(schema._zod.def.element, at);
  if (schema instanceof core.$ZodOptional || schema instanceof core.$ZodNullable || schema instanceof core.$ZodDefault)
    return lintZod(schema._zod.def.innerType, at);
  if (schema instanceof core.$ZodPipe) return [...lintZod(schema._zod.def.in, at), ...lintZod(schema._zod.def.out, at)];
  if (schema instanceof core.$ZodRecord) return lintZod(schema._zod.def.valueType, at);
  if (schema instanceof core.$ZodUnion) return schema._zod.def.options.flatMap(o => lintZod(o, at));
  return [];
}

/** The protected fields of a contract's input and output shapes, as "<kind>.<fn> input|output: <path>". */
export function lintContractInputs(
  /** @type {string} */ kind,
  /** @type {{ functions: { [fn: string]: { input: z.core.$ZodType, output: z.core.$ZodType } } }} */ contract
) {
  return Object.entries(contract.functions).flatMap(([fn, spec]) => [
    ...lintZod(spec.input).map(p => `${kind}.${fn} input: ${p}`),
    ...lintZod(spec.output).map(p => `${kind}.${fn} output: ${p}`)
  ]);
}

/** @returns {string[]} */
function schemaFiles(/** @type {string} */ dir) {
  /** @type {string[]} */
  const out = [];
  for (const n of readdirSync(dir)) {
    if (n === "node_modules" || n.startsWith(".")) continue;
    if (n.endsWith("planted") && statSync(path.join(dir, n)).isDirectory())
      continue; /* a planted breach is linted only when named */
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) out.push(...schemaFiles(p));
    else if (n.endsWith(".schema.json")) out.push(p);
  }
  return out;
}

export async function lintFolders(/** @type {string[]} */ folders) {
  const problems = [];
  let files = 0;
  for (const f of folders) {
    for (const file of schemaFiles(path.resolve(f))) {
      files++;
      let json;
      try {
        json = JSON.parse(readFileSync(file, "utf8"));
      } catch (e) {
        problems.push(`${path.relative(process.cwd(), file)}: not JSON (${e instanceof Error ? e.message : e})`);
        continue;
      }
      for (const p of lintJsonSchema(json, [], {
        output: path.basename(file) === "output.schema.json",
        pictures: path.basename(file) === "input.schema.json"
      }))
        problems.push(
          `${path.relative(process.cwd(), file)}: ${p} is a protected field (age, gender, origin, religion, health or family situation)`
        );
    }
  }
  for (const kind of KINDS) {
    const contract = (await import(`./contracts/${kind}.mjs`)).default;
    problems.push(...lintContractInputs(kind, contract).map(l => `${l} is a protected field`));
  }
  return { files, problems };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const folders = process.argv.slice(2);
  if (!folders.length) {
    console.log("usage: node server/connectors/lint-inputs.mjs <folder> [<folder> ...]");
    process.exit(2);
  }
  const { files, problems } = await lintFolders(folders);
  for (const p of problems) console.log(p);
  if (problems.length) process.exit(1);
  console.log(`lint-inputs: ok, ${files} schema files and ${KINDS.length} contracts read`);
}
