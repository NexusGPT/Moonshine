#!/usr/bin/env node
/* pnpm run setup:nexus-ai [-- --dry-run] [-- --model-name <name> --model-provider <provider>]
   (also: node scripts/setup-nexus-ai.mjs)
   Makes one Nexus AI task per step folder of ai-steps/ (its prompt.md, input.schema.json and output.schema.json, read
   by the core's readStep), then prints the lines to set: NEXUS_TASK_<STEP>=<id> in the server's environment and the
   ai_steps lines of moonshine.settings.yaml. A step whose NEXUS_TASK_<STEP> is already set is kept, not made again.
   The model of the tasks: the two flags, else connector_settings.ai-steps.nexus.model_name and model_provider of the
   settings file; without them the command stops in words. --dry-run prints each body's field names and sizes and
   whether its formats were rewritten (references written out: n; lists rewritten: n; simplified: which or not
   simplified; alternatives: input n to n, output n to n), and sends nothing. Needs NEXUS_BASE_URL and NEXUS_API_KEY (never printed).
   The create route: POST <NEXUS_BASE_URL>/api/public/v1/skills/tasks, header "api-key", the body of bodyOf() -> { data: { id } }.
   The formats of a body are the step's schemas written out (writeOut): no "$ref" and no prefixItems, which the service
   refuses; a format with more than MAX_ALTERNATIVES alternative forms is sent simpler (simplify), as the model refuses
   one whose grammar is too large. The step folders are not changed, and the core checks every answer against them
   (server/ai/step.mjs runStep). */

import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ConnectorError, codeOf, messageOf } from "../../../server/connectors/errors.mjs";
import { readStep, promptText } from "../../../server/ai/step.mjs";
import { readSettings } from "../../../server/settings/load.mjs";
import { KEY_VAR, BASE_VAR, PROVIDERS, taskVar, settingOf, callTasks, unwrap } from "./client.mjs";

/** @import { Json, JsonObject } from "../../../server/connectors/contracts/_shapes.mjs" */
/** @typedef {JsonObject} Schema */
/** One task to make. @typedef {{ step: string, name: string, variable: string, folder: string, prompt: string,
      inputSchema: Schema | null, outputSchema: Schema | null, cases: number, missing: string[] }} Task */
/** The model of the tasks. @typedef {{ modelName?: string, modelProvider?: string }} Model */
/** @typedef {{ before: number, after: number, simplified: boolean }} Counted */
/** What formatsOf answers, or the two formats alone when it stopped. @typedef {{ input: Schema, output: Schema, refs: number, lists: number,
      simplified: { input: Counted, output: Counted } } | { input: Schema, output: Schema, stopped: string }} Formats */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const STEPS = path.join(ROOT, "ai-steps");

const FILES = ["prompt.md", "input.schema.json", "output.schema.json"];

/** One task per step folder of ai-steps/ (a folder with a prompt.md), in name order. A folder without its two schemas
    is listed with missing: [the files]; its task is not made (makeTasks stops before any call). */
/** @returns {Task[]} */
export function planTasks() {
  return readdirSync(STEPS, { withFileTypes: true })
    .filter(d => d.isDirectory() && existsSync(path.join(STEPS, d.name, "prompt.md")))
    .map(d => d.name)
    .sort()
    .map(name => {
      const base = { step: name, name: `moonshine-${name}`, variable: taskVar(name), folder: `ai-steps/${name}/` };
      const missing = FILES.filter(f => !existsSync(path.join(STEPS, name, f)));
      if (missing.length)
        return {
          ...base,
          prompt: promptText(readFileSync(path.join(STEPS, name, "prompt.md"), "utf8")),
          inputSchema: null,
          outputSchema: null,
          cases: 0,
          missing
        };
      const s = readStep(name);
      return {
        ...base,
        prompt: s.prompt,
        inputSchema: s.inputSchema,
        outputSchema: s.outputSchema,
        cases: s.cases.length,
        missing: []
      };
    });
}

/** The lines to set: the environment's, then the settings file's. made: [{ step, variable, id }] */
export function settingLines(/** @type {{ step: string, variable: string, id: string }[]} */ made) {
  return [
    "# in the environment of the server:",
    ...made.map(t => `${t.variable}=${t.id}`),
    "# in moonshine.settings.yaml (the steps to run on Nexus):",
    "ai_steps:",
    ...made.map(t => `  ${t.step}: { runner: nexus }`)
  ];
}

/** @param {Json | undefined} v @returns {v is Schema} */
const isMap = v => v !== null && typeof v === "object" && !Array.isArray(v);
/** A JSON object, or a stop: for a value the code knows to be one. */
const asMap = (/** @type {Json | undefined} */ v) => {
  if (!isMap(v)) throw new TypeError("a JSON object was expected");
  return v;
};
/** A JSON list, or a stop: for a value the code knows to be one. */
const asList = (/** @type {Json | undefined} */ v) => {
  if (!Array.isArray(v)) throw new TypeError("a JSON list was expected");
  return v;
};
const filled = (/** @type {unknown} */ v) => (typeof v === "string" ? v.trim() : "");

/** The field map the service takes for a schema: its "properties", every nested level kept; {} when it has none. */
export const fieldMap = (/** @type {Json | undefined} */ schema) =>
  isMap(schema) && isMap(schema.properties) ? structuredClone(schema.properties) : {};

const REF = /^#\/(\$defs|definitions)\/(.+)$/;
const DEFS = ["$defs", "definitions"];

/** A step's schema as the service takes it, the step's own schema left unchanged: every "$ref" to "#/$defs/<name>" or
    "#/definitions/<name>" is replaced, at any depth, by the definition it names (its own fields beside the "$ref" kept),
    and the "$defs" and "definitions" maps are dropped; a list written with prefixItems becomes "items" holding "anyOf"
    of the listed forms (the one form when they are all equal, and the schema of further items when "items" allows
    them), with "minItems" and "maxItems" equal to the count when "items" is false. A reference that names no
    definition, or a definition that refers to itself in a circle, throws ConnectorError invalid naming the step.
    -> { schema, refs: references written out, lists: lists rewritten } */
export function writeOut(/** @type {Json} */ schema, /** @type {string} */ step) {
  const counts = { refs: 0, lists: 0 };
  const defOf = (/** @type {string} */ ref) => {
    const m = REF.exec(ref);
    const name = m && decodeURIComponent(m[2]).replace(/~1/g, "/").replace(/~0/g, "~");
    const defs = m && isMap(schema) ? schema[m[1]] : undefined;
    const def = name !== null && isMap(defs) ? defs[name] : undefined;
    if (!isMap(def))
      throw new ConnectorError(
        "invalid",
        `the format of the step ${step} refers to ${ref}, which names no definition of its schema: no task made`
      );
    return def;
  };
  /** @type {(node: Json, path: string[]) => Json} */
  const walk = (node, path) => {
    if (Array.isArray(node)) return node.map(n => walk(n, path));
    if (!isMap(node)) return node;
    if (typeof node.$ref === "string") {
      const ref = node.$ref;
      if (path.includes(ref))
        throw new ConnectorError(
          "invalid",
          `the format of the step ${step} refers to itself in a circle (${[...path.slice(path.indexOf(ref)), ref].join(" -> ")}), so it cannot be written out in full: no task made`
        );
      counts.refs += 1;
      const { $ref, ...own } = node;
      return { ...asMap(walk(defOf(ref), [...path, ref])), ...asMap(walk(own, path)) };
    }
    /** @type {Schema} */
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (DEFS.includes(k) || k === "prefixItems") continue;
      out[k] =
        k === "enum" || k === "const" || k === "default" || k === "examples" ? structuredClone(v) : walk(v, path);
    }
    if (Array.isArray(node.prefixItems)) {
      counts.lists += 1;
      const closed = node.items === false;
      const forms = [...node.prefixItems.map(n => walk(n, path)), ...(isMap(node.items) ? [out.items] : [])];
      const unique = forms.filter((f, i) => forms.findIndex(g => JSON.stringify(g) === JSON.stringify(f)) === i);
      out.items = unique.length === 1 ? unique[0] : { anyOf: unique };
      if (closed) {
        out.minItems = node.prefixItems.length;
        out.maxItems = node.prefixItems.length;
      }
    }
    return out;
  };
  return { schema: walk(schema, []), ...counts };
}

/* The most alternative forms a format sent may hold: the branches of every anyOf and oneOf, at any depth, added up. A
   format past it is refused by the model (its compiled grammar is too large); the model's own limit is not published,
   so 12 is a stand-in value, the one of the task API stand-in. */
export const MAX_ALTERNATIVES = 12;

const NOTES = ["enum", "const", "default", "examples"];
const NAMED = ["properties", "patternProperties"];
const GROUPS = ["anyOf", "oneOf"];
const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) => JSON.stringify(a) === JSON.stringify(b);
const distinct = (/** @type {Json[]} */ list) => list.filter((v, i) => list.findIndex(w => same(w, v)) === i);

/** The alternative forms of a schema's field map: the branches of every anyOf and oneOf, added up. */
export function alternativesOf(/** @type {Json} */ schema) {
  /** @type {(node: Json) => number} */
  const visit = node => {
    if (Array.isArray(node)) return node.reduce((/** @type {number} */ n, x) => n + visit(x), 0);
    if (!isMap(node)) return 0;
    let n = 0;
    for (const [k, v] of Object.entries(node)) {
      if (NOTES.includes(k)) continue;
      if (GROUPS.includes(k) && Array.isArray(v)) n += v.length;
      n += NAMED.includes(k) && isMap(v) ? visit(Object.values(v)) : visit(v);
    }
    return n;
  };
  return visit(Object.values(fieldMap(schema)));
}

const valueType = (/** @type {Json} */ v) =>
  v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;
const fixedOf = (/** @type {Schema} */ f) => ("const" in f ? [f.const] : Array.isArray(f.enum) ? f.enum : null);
/** The types a form allows: its "type", else the types of its fixed values, else object or array by its keywords; null when any. */
const typesOf = (/** @type {Json} */ f) => {
  if (!isMap(f)) return null;
  if (typeof f.type === "string") return [f.type];
  if (Array.isArray(f.type)) return f.type;
  const fixed = fixedOf(f);
  if (fixed) return distinct(fixed.map(valueType));
  if (isMap(f.properties)) return ["object"];
  if (isMap(f.items)) return ["array"];
  return null;
};
const isObjectForm = (/** @type {Json} */ f) => same(typesOf(f), ["object"]);

/** One form for a list of alternative forms: equal forms are that form; fixed values become the list of them all (enum);
    object forms become one object holding every property (merged the same way), required only when every one requires
    it, closed when every one is closed; array forms keep their items merged; other forms become their types only. */
/** The forms that are objects holding the key and whose types include the type; types[i] are the types of forms[i]. */
function formsWith(
  /** @type {Json[]} */ forms,
  /** @type {(Json[] | null)[]} */ types,
  /** @type {string} */ type,
  /** @type {string} */ key
) {
  return forms.flatMap((f, i) => (isMap(f) && types[i]?.includes(type) && isMap(f[key]) ? [f] : []));
}

/** @param {Json[]} forms @returns {Json} */
function mergeForms(forms) {
  const unique = distinct(forms);
  if (unique.length === 1) return unique[0];
  const fixed = unique.map(f => (isMap(f) ? fixedOf(f) : null));
  if (fixed.every(Boolean)) {
    const words = distinct(fixed.flat());
    const types = distinct(words.map(valueType));
    return { ...(types.length === 1 ? { type: types[0] } : {}), enum: words };
  }
  const types = unique.map(typesOf);
  if (types.some(t => !t)) return {};
  let all = distinct(types.flat());
  if (all.includes("number")) all = all.filter(t => t !== "integer");
  /** @type {Schema} */
  const out = { type: all.length === 1 ? all[0] : all };
  const objects = formsWith(unique, types, "object", "properties");
  if (objects.length) {
    /** @type {{ [name: string]: Json[] }} */
    const props = {};
    for (const f of objects) for (const [k, v] of Object.entries(asMap(f.properties))) (props[k] ??= []).push(v);
    if (objects.every(f => f.additionalProperties === false)) out.additionalProperties = false;
    const required = asList(objects[0].required ?? []).filter(n =>
      objects.every(f => asList(f.required ?? []).includes(n))
    );
    if (required.length) out.required = required;
    out.properties = Object.fromEntries(Object.entries(props).map(([k, fs]) => [k, mergeForms(fs)]));
  }
  const arrays = formsWith(unique, types, "array", "items");
  if (arrays.length) out.items = mergeForms(arrays.map(f => f.items));
  return out;
}

/** A written-out schema in a simpler form when its field map holds more than MAX_ALTERNATIVES alternative forms: each
    anyOf or oneOf whose forms are all objects becomes one object form (mergeForms), the deepest groups first, so nested
    groups merge too; when that is not enough, every group is merged. No property name is lost; the schema given is not
    changed. Within the limit the schema is kept. -> { schema, before, after, simplified } */
export function simplify(/** @type {Json} */ schema) {
  const before = alternativesOf(schema);
  if (before <= MAX_ALTERNATIVES) return { schema, before, after: before, simplified: false };
  const pass = (/** @type {boolean} */ every) => {
    /** @type {(node: Json) => Json} */
    const walk = node => {
      if (Array.isArray(node)) return node.map(walk);
      if (!isMap(node)) return node;
      /** @type {Schema} */
      const out = {};
      for (const [k, v] of Object.entries(node)) {
        out[k] = NOTES.includes(k)
          ? structuredClone(v)
          : NAMED.includes(k) && isMap(v)
            ? Object.fromEntries(Object.entries(v).map(([n, f]) => [n, walk(f)]))
            : walk(v);
      }
      for (const g of GROUPS) {
        if (!Array.isArray(out[g]) || !(every || out[g].every(isObjectForm))) continue;
        const { [g]: forms, ...rest } = out;
        return { ...rest, ...asMap(mergeForms(asList(forms))) };
      }
      return out;
    };
    return walk(schema);
  };
  let simpler = pass(false);
  if (alternativesOf(simpler) > MAX_ALTERNATIVES) simpler = pass(true);
  return { schema: simpler, before, after: alternativesOf(simpler), simplified: true };
}

/** The two formats of a task, written out (writeOut) and simplified past the limit (simplify):
    { input, output, refs, lists, simplified: { input, output } (each { before, after, simplified }) }. */
export function formatsOf(/** @type {Task} */ t) {
  const i = writeOut(t.inputSchema, t.step);
  const o = writeOut(t.outputSchema, t.step);
  const si = simplify(i.schema);
  const so = simplify(o.schema);
  const count = (/** @type {Counted} */ { before, after, simplified }) => ({ before, after, simplified });
  return {
    input: fieldMap(si.schema),
    output: fieldMap(so.schema),
    refs: i.refs + o.refs,
    lists: i.lists + o.lists,
    simplified: { input: count(si), output: count(so) }
  };
}

/** The creation body of one task. model: { modelName, modelProvider }. */
export function bodyOf(
  /** @type {Task} */ t,
  /** @type {Model} */ model,
  /** @type {{ input: Schema, output: Schema }} */ formats = formatsOf(t)
) {
  return {
    name: t.name,
    kind: "GENERATIVE",
    description: `The AI step ${t.step}, made from ${t.folder}`,
    modelName: model.modelName,
    modelProvider: model.modelProvider,
    prompt: t.prompt,
    inputFormat: "json",
    outputFormat: "json",
    generation: { jsonInputSchema: formats.input, jsonOutputSchema: formats.output }
  };
}

/** The value of a flag: "--flag value" or "--flag=value"; "" when it is absent. */
function flagOf(/** @type {string[]} */ argv, /** @type {string} */ flag) {
  const i = argv.findIndex(a => a === flag || a.startsWith(flag + "="));
  if (i < 0) return "";
  return filled(argv[i] === flag ? argv[i + 1] : argv[i].slice(flag.length + 1));
}

const MODEL_SENTENCE = `the model of the tasks is not set: give --model-name <name> and --model-provider <${PROVIDERS.join(" | ")}>, or set model_name and model_provider under connector_settings: ai-steps: nexus: in moonshine.settings.yaml`;

/** The model of the tasks: the two flags, else the settings file's connector_settings.ai-steps.nexus. Never a name of the
    code. -> { modelName, modelProvider } with "" for a part that is not set. */
/** @param {{ argv?: string[], settings?: Pick<import("../../../server/connectors/contracts/_shapes.mjs").Settings, "connector_settings"> | null }} [given] */
export function modelOf({ argv = [], settings = null } = {}) {
  const own = settings?.connector_settings?.["ai-steps"]?.nexus ?? {};
  return {
    modelName: flagOf(argv, "--model-name") || filled(own.model_name),
    modelProvider: flagOf(argv, "--model-provider") || filled(own.model_provider)
  };
}

/** Throws ConnectorError invalid, in words, when a part of the model is missing or the provider is not one the service takes. */
export function checkModel(/** @type {Model} */ model) {
  if (!model?.modelName || !model?.modelProvider) throw new ConnectorError("invalid", MODEL_SENTENCE);
  if (!PROVIDERS.includes(model.modelProvider))
    throw new ConnectorError("invalid", `the model provider must be one of ${PROVIDERS.join(", ")}`);
}

/** One line per field of a body: its name and its size (characters of a text, fields and characters of a map). */
export function bodyLines(/** @type {{ [key: string]: Json | undefined }} */ body) {
  const size = (/** @type {Json | undefined} */ v) =>
    typeof v === "string"
      ? `${v.length} characters`
      : isMap(v)
        ? `${Object.keys(v).length} fields, ${JSON.stringify(v).length} characters`
        : `${JSON.stringify(v).length} characters`;
  const lines = [];
  for (const [k, v] of Object.entries(body)) {
    if (k === "generation") for (const [g, gv] of Object.entries(asMap(v))) lines.push(`generation.${g} (${size(gv)})`);
    else lines.push(v ? `${k} (${size(v)})` : `${k} (not set)`);
  }
  return lines;
}

/** The dry run's words on the formats of formatsOf(): rewritten or kept, the counts of writeOut, which format was
    simplified and the alternative forms of each before and after. */
export function formatsLine(/** @type {Exclude<Formats, { stopped: string }>} */ f) {
  const { input: i, output: o } = f.simplified;
  const which = [i.simplified && "input", o.simplified && "output"].filter(Boolean).join(" and ");
  return `${f.refs || f.lists || which ? "rewritten" : "kept as written"} (references written out: ${f.refs}; lists rewritten: ${f.lists}; ${which ? `simplified: ${which}` : "not simplified"}; alternatives: input ${i.before} to ${i.after}, output ${o.before} to ${o.after})`;
}

const at = (/** @type {Json | undefined} */ v, /** @type {string} */ k) => (isMap(v) ? v[k] : undefined);
/** @param {Json | undefined} v @returns {v is string} */
const named = v => typeof v === "string" && v.trim() !== "";
const idOf = (/** @type {Json} */ b) =>
  [at(b, "id"), at(at(b, "task"), "id"), at(unwrap(b), "id"), at(at(unwrap(b), "task"), "id")].find(named) ?? null;

/** Makes the tasks not set yet; answers [{ step, variable, id, kept }]. model: { modelName, modelProvider }. */
/** @param {{ env?: import("../../../server/connectors/contracts/_shapes.mjs").Env, plan?: Task[], model?: { modelName?: string, modelProvider?: string }, log?: (line: string) => void }} [given] */
export async function makeTasks({ env = process.env, plan = planTasks(), model = {}, log = () => {} } = {}) {
  const key = settingOf(env, KEY_VAR);
  const base = settingOf(env, BASE_VAR);
  for (const [name, v] of [
    [KEY_VAR, key],
    [BASE_VAR, base]
  ])
    if (!v) throw new ConnectorError("not-connected", `the environment variable ${name} is not set`);
  checkModel(model);
  const unready = plan.filter(t => t.missing?.length && !settingOf(env, t.variable));
  if (unready.length)
    throw new ConnectorError(
      "invalid",
      `a step folder is not complete, no task made: ${unready.map(t => `${t.folder} has no ${t.missing.join(", ")}`).join("; ")}`
    );
  const bodies = new Map(plan.filter(t => !settingOf(env, t.variable)).map(t => [t.step, bodyOf(t, model)]));
  const made = [];
  for (const t of plan) {
    const kept = settingOf(env, t.variable);
    if (kept) {
      made.push({ step: t.step, variable: t.variable, id: kept, kept: true });
      log(`kept task ${t.name}: ${t.variable} is set`);
      continue;
    }
    const { body } = await callTasks({ base, key }, "POST", "/skills/tasks", bodies.get(t.step), {
      timeoutMs: 30000,
      what: `the task ${t.name}`
    });
    const id = idOf(body);
    if (!id) throw new ConnectorError("refused", `the task API made ${t.name} but answered no id`);
    made.push({ step: t.step, variable: t.variable, id, kept: false });
    log(`made task ${t.name}: ${id}`);
  }
  return made;
}

export async function main(
  argv = process.argv.slice(2),
  /** @type {import("../../../server/connectors/contracts/_shapes.mjs").Env} */ env = process.env
) {
  const plan = planTasks();
  const model = modelOf({ argv, settings: readSettings().settings });
  if (argv.includes("--dry-run")) {
    for (const t of plan) {
      console.log(
        `would make task ${t.name} from ${t.folder} (${t.missing.length ? `not ready: no ${t.missing.join(", ")}` : `prompt ${t.prompt.length} characters, ${t.cases} cases`})`
      );
      /** @type {Formats} */
      let f;
      try {
        f = formatsOf(t);
      } catch (e) {
        f = { input: fieldMap(t.inputSchema), output: fieldMap(t.outputSchema), stopped: messageOf(e) };
      }
      console.log(`  body: ${bodyLines(bodyOf(t, model, f)).join(", ")}`);
      console.log("stopped" in f ? `  formats: stopped: ${f.stopped}` : `  formats: ${formatsLine(f)}`);
    }
    console.log(
      `${plan.length} tasks, one per step folder; nothing sent (dry run). The lines to set after the real run:`
    );
    for (const l of settingLines(plan.map(t => ({ ...t, id: "<the id made>" })))) console.log(l);
    try {
      checkModel(model);
    } catch (e) {
      console.log(`before the real run: ${messageOf(e)}`);
    }
    return 0;
  }
  try {
    const made = await makeTasks({ env, plan, model, log: (/** @type {string} */ l) => console.log(l) });
    console.log(`${made.length} tasks, one per step folder. Set these lines, then restart:`);
    for (const l of settingLines(made)) console.log(l);
    return 0;
  } catch (e) {
    console.log(`set-up stopped: ${codeOf(e) ? codeOf(e) + ": " : ""}${messageOf(e)}`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = await main();
