/* A stand-in of the Nexus task API, with invented answers. It listens on 127.0.0.1 only and answers the service's
   own addresses, header and body shapes:

     const api = await startTaskApiStub({ answers: { "<task id>": { echo: "invented" } }, keys: ["invented-key"] });
     api.url          the base address (http://127.0.0.1:<port>); every address is under <url>/api/public/v1
     api.calls        every request: { method, path, body }
     api.created      every task made: { id, body }
     await api.close()

   The key goes in the header "api-key"; without one (or, when `keys` is given, with a key not in it) the answer is
   401 { success: false, error: { code: "UNAUTHORIZED", message } }. The old addresses (/v1/tasks...) answer 404
   before any key is read.
     POST /api/public/v1/skills/tasks/<id>/execute  { input, modelOverride? }
          -> 200 { success: true, data: { output: answers[id] } }; an unknown id: 404; a body that is not this shape: 400
     POST /api/public/v1/skills/tasks  the creation body (name, modelName, modelProvider, generation required; prompt at
          the root; inputFormat and outputFormat lower case; generation.jsonInputSchema and jsonOutputSchema a flat map of
          fields with no outer { type, properties }) -> 201 { success: true, data: { id: "task-made-<n>" } }; else 400
     GET  /api/public/v1/skills/tasks?limit=<n>  -> 200 { success: true, data: [the first n tasks made, as { id, name }] }
   A format (generation.jsonInputSchema or jsonOutputSchema) is refused as the service refuses it, with 400 and the
   service's kind of message: a "$ref" that does not resolve inside the format itself, the keyword prefixItems, or more
   alternative forms (anyOf and oneOf branches added up) than MAX_ALTERNATIVES, a stand-in value of the model's limit. The
   creation of such a task is refused; so is a run on a task given as `tasks: { "<id>": { generation } }` whose format
   holds one. A task made here can be run too: it answers answers[id], else {}. */

import http from "node:http";

/** @typedef {{ [key: string]: unknown }} JsonMap */

const API = "/api/public/v1";
/** @type {readonly unknown[]} */
const PROVIDERS = ["OPEN_AI", "ANTHROPIC", "GOOGLE_AI", "KIMI", "JEV"];
/** @type {readonly unknown[]} */
const REASONING = [
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
  "fast",
  "detailed",
  "extended",
  "dynamic",
  "none"
];
const CREATE_FIELDS = [
  "name",
  "kind",
  "description",
  "modelName",
  "modelProvider",
  "customModelId",
  "prompt",
  "temperature",
  "reasoningLevel",
  "inputFormat",
  "outputFormat",
  "multimodal",
  "allowDuplicate",
  "fewShots",
  "generation"
];
const GENERATION_FIELDS = [
  "multimodal",
  "prompt",
  "expectedInput",
  "jsonInputSchema",
  "expectedOutput",
  "jsonOutputSchema",
  "documentTemplateId"
];

/** @param {unknown} v @returns {v is JsonMap} */
const isMap = v => v !== null && typeof v === "object" && !Array.isArray(v);
/** @param {unknown} v @returns {v is string} */
const isText = v => typeof v === "string" && v.trim() !== "";

/** The first fault of a modelOverride, or null. */
function overrideFault(/** @type {unknown} */ o) {
  if (!isMap(o)) return "modelOverride must be an object";
  if (!isText(o.modelName)) return "modelOverride.modelName is required";
  if (!PROVIDERS.includes(o.modelProvider)) return `modelOverride.modelProvider must be one of ${PROVIDERS.join(", ")}`;
  if (o.reasoningLevel !== undefined && !REASONING.includes(o.reasoningLevel))
    return "modelOverride.reasoningLevel is not a known level";
  return null;
}

/** The first fault of a field map of generation (a flat map of JSON Schema nodes, no outer wrapper), or null. */
function mapFault(/** @type {string} */ name, /** @type {unknown} */ m) {
  if (m === undefined) return null;
  if (!isMap(m)) return `generation.${name} must be an object`;
  if (m.type === "object" && isMap(m.properties))
    return `generation.${name} is a flat map of fields, not a schema with type and properties`;
  for (const [k, node] of Object.entries(m))
    if (!isMap(node)) return `generation.${name}.${k} must be a JSON Schema node`;
  return null;
}

/** The value at a local JSON pointer ("#/a/b") of a format, or undefined. */
function pointed(/** @type {unknown} */ format, /** @type {unknown} */ ref) {
  if (typeof ref !== "string" || !ref.startsWith("#/")) return undefined;
  let at = format;
  for (const part of ref
    .slice(2)
    .split("/")
    .map(p => decodeURIComponent(p).replace(/~1/g, "/").replace(/~0/g, "~"))) {
    if (!isMap(at) || !Object.hasOwn(at, part)) return undefined;
    at = at[part];
  }
  return at;
}

const NAMED = ["properties", "patternProperties", "$defs", "definitions"];

/* The most alternative forms a format may hold: the branches of every anyOf and oneOf, at any depth, added up. The real
   limit is the model's own (the size of the grammar it compiles from the format) and is not published; 12 is a
   stand-in value. */
export const MAX_ALTERNATIVES = 12;

/** The alternative forms of one format (a flat map of fields): the branches of every anyOf and oneOf, added up. */
export function alternativesOf(/** @type {unknown} */ format) {
  /** @param {unknown} node @returns {number} */
  const visit = node => {
    if (Array.isArray(node)) return node.reduce((n, x) => n + visit(x), 0);
    if (!isMap(node)) return 0;
    let n = 0;
    for (const [k, v] of Object.entries(node)) {
      if (k === "enum" || k === "const" || k === "default" || k === "examples") continue;
      if ((k === "anyOf" || k === "oneOf") && Array.isArray(v)) n += v.length;
      n += NAMED.includes(k) && isMap(v) ? visit(Object.values(v)) : visit(v);
    }
    return n;
  };
  return isMap(format) ? visit(Object.values(format)) : 0;
}

/** The first fault the service finds in one format (a flat map of fields), or null: a reference that does not resolve
    inside the format, prefixItems, or more alternative forms than MAX_ALTERNATIVES. */
export function formatFault(/** @type {string} */ name, /** @type {unknown} */ format) {
  if (!isMap(format)) return null;
  /** @type {string | null} */
  let fault = null;
  /** @param {unknown} node @returns {void} */
  const visit = node => {
    if (fault) return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!isMap(node)) return;
    if ("$ref" in node && !isMap(pointed(format, node.$ref))) {
      fault = `${name} references "${node.$ref}", which does not resolve to a definition in the schema. Define it under a top-level "$defs" beside a top-level "properties" object, or replace the reference with the schema it stands for.`;
      return;
    }
    if ("prefixItems" in node) {
      fault = `the model's provider rejected this request (HTTP 400): output_config.format.schema: For 'array' type, property 'prefixItems' is not supported.`;
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === "enum" || k === "const" || k === "default" || k === "examples") continue;
      if (NAMED.includes(k) && isMap(v)) Object.values(v).forEach(visit);
      else visit(v);
    }
  };
  Object.values(format).forEach(visit);
  if (!fault && alternativesOf(format) > MAX_ALTERNATIVES)
    fault =
      "the model's provider rejected this request (HTTP 400): The compiled grammar is too large, which would cause performance issues. Simplify your tool schemas or reduce the number of strict tools.";
  return fault;
}

const generationFault = (/** @type {unknown} */ g) =>
  isMap(g)
    ? (formatFault("jsonInputSchema", g.jsonInputSchema) ?? formatFault("jsonOutputSchema", g.jsonOutputSchema))
    : null;

/** The first fault of a creation body, or null. */
function createFault(/** @type {unknown} */ b) {
  if (!isMap(b)) return "the body must be an object";
  const extra = Object.keys(b).filter(k => !CREATE_FIELDS.includes(k));
  if (extra.length) return `unknown fields: ${extra.join(", ")}`;
  if (!isText(b.name)) return "name is required";
  if (!isText(b.modelName)) return "modelName is required";
  if (!PROVIDERS.includes(b.modelProvider)) return `modelProvider must be one of ${PROVIDERS.join(", ")}`;
  if (b.kind !== undefined && !["GENERATIVE", "DECISION"].some(x => x === b.kind))
    return "kind must be GENERATIVE or DECISION";
  if (b.prompt !== undefined && typeof b.prompt !== "string") return "prompt must be a text";
  if (b.inputFormat !== undefined && !["text", "json"].some(x => x === b.inputFormat))
    return "inputFormat must be text or json";
  if (b.outputFormat !== undefined && !["text", "json", "template"].some(x => x === b.outputFormat))
    return "outputFormat must be text, json or template";
  if (b.reasoningLevel !== undefined && !REASONING.includes(b.reasoningLevel))
    return "reasoningLevel is not a known level";
  if (!isMap(b.generation)) return "generation is required";
  const gextra = Object.keys(b.generation).filter(k => !GENERATION_FIELDS.includes(k));
  if (gextra.length) return `unknown fields in generation: ${gextra.join(", ")}`;
  return (
    mapFault("jsonInputSchema", b.generation.jsonInputSchema) ??
    mapFault("jsonOutputSchema", b.generation.jsonOutputSchema) ??
    generationFault(b.generation)
  );
}

/** @param {{ answers?: { [id: string]: unknown }, keys?: string[] | null, tasks?: { [id: string]: { generation?: unknown } } }} [opts] */
export async function startTaskApiStub({ answers = {}, keys = null, tasks = {} } = {}) {
  /** @type {{ method: string | undefined, path: string | undefined, body: unknown }[]} */
  const calls = [];
  /** @type {{ id: string, body: JsonMap }[]} */
  const created = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (/** @type {Buffer} */ c) => {
      raw += c;
    });
    req.on("end", () => {
      let body = null;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        body = raw;
      }
      calls.push({ method: req.method, path: req.url, body });
      const send = (/** @type {number} */ code, /** @type {unknown} */ obj) => {
        res.writeHead(code, { "content-type": "application/json" });
        res.end(JSON.stringify(obj));
      };
      const fail = (/** @type {number} */ code, /** @type {string} */ error, /** @type {string} */ message) =>
        send(code, { success: false, error: { code: error, message } });
      const url = new URL(req.url || "/", "http://127.0.0.1");
      if (!url.pathname.startsWith(API + "/")) return fail(404, "NOT_FOUND", "no such address");
      const key = req.headers["api-key"];
      if (!isText(key) || (keys && !keys.includes(key)))
        return fail(401, "UNAUTHORIZED", "a valid key is required in the header api-key");
      const p = url.pathname.slice(API.length);
      const run = /^\/skills\/tasks\/([^/]+)\/execute$/.exec(p);
      if (run && req.method === "POST") {
        const id = decodeURIComponent(run[1]);
        const task = Object.hasOwn(tasks, id) ? tasks[id] : created.find(t => t.id === id)?.body;
        if (!Object.hasOwn(answers, id) && !task) return fail(404, "NOT_FOUND", "no such task");
        if (!isMap(body) || !("input" in body)) return fail(400, "BAD_REQUEST", "input is required");
        const extra = Object.keys(body).filter(k => k !== "input" && k !== "modelOverride");
        if (extra.length) return fail(400, "BAD_REQUEST", `unknown fields: ${extra.join(", ")}`);
        const fault =
          (body.modelOverride === undefined ? null : overrideFault(body.modelOverride)) ??
          generationFault(task?.generation);
        if (fault) return fail(400, "BAD_REQUEST", fault);
        return send(200, { success: true, data: { output: Object.hasOwn(answers, id) ? answers[id] : {} } });
      }
      if (p === "/skills/tasks" && req.method === "POST") {
        const fault = createFault(body);
        if (fault) return fail(400, "BAD_REQUEST", fault);
        const id = `task-made-${created.length + 1}`;
        created.push({ id, body });
        return send(201, { success: true, data: { id } });
      }
      if (p === "/skills/tasks" && req.method === "GET") {
        const limit = Number(url.searchParams.get("limit") ?? 20);
        return send(200, { success: true, data: created.slice(0, limit).map(t => ({ id: t.id, name: t.body.name })) });
      }
      return fail(404, "NOT_FOUND", "no such address");
    });
  });
  await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
  const address = server.address();
  return {
    url: `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`,
    calls,
    created,
    close: () =>
      new Promise(r => {
        server.closeAllConnections();
        server.close(r);
      })
  };
}
