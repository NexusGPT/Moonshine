/* The key typed in a Connect window is the key the connector works with, not only the one its test tries. Each connector is loaded
   as the server loads it (server/connectors/registry.ts) with a typed key, and does one piece of its work against a stand-in on
   127.0.0.1 that keeps the headers it receives. Every key is invented. Left out, and proved in their own tests: HubSpot (one fixed
   address), the mail server (no HTTP) and the example CRM (its name stays in its folder).
   Run: node --test connectors/typed-key.test.ts */
import assert from "node:assert/strict";
import http from "node:http";
import { after, before, test } from "node:test";
import { loadConnector } from "../server/connectors/registry.ts";
import { portOf } from "../server/port-of.ts";
import { readSettings } from "../server/settings/load.ts";

const KEY = ["pk_v1", "invented", "typed", "7c1a"].join("_");
const packed = (...values: string[]) => values.map(encodeURIComponent).join("|");

type Case = {
  kind: string;
  name: string;
  /** what the window hands the server, when it asks for more than a key */
  typed?: (base: string) => string;
  /** what only the server can say of the service */
  env: (base: string) => Record<string, string>;
  work: [fn: string, input: object];
};
const PDF = { name: "cv.pdf", type: "pdf", base64: Buffer.from("%PDF-1.4 invented").toString("base64") };
const STEP = { step: "read-need", prompt: "Invented prompt.", input: {}, inputSchema: {}, outputSchema: {}, cases: [] };
const CASES: Case[] = [
  {
    kind: "people-search",
    name: "prism",
    env: b => ({ APP_PRISM_BASE: b }),
    work: ["search", { sections: {}, keywords: "planner" }]
  },
  {
    kind: "people-search",
    name: "pdl",
    env: b => ({ APP_PDL_BASE: b }),
    work: ["search", { sections: {}, keywords: "planner" }]
  },
  {
    kind: "people-search",
    name: "renidly",
    env: b => ({ APP_RENIDLY_BASE: b }),
    work: ["search", { sections: {}, keywords: "planner" }]
  },
  {
    kind: "people-search",
    name: "nexus-similar",
    env: b => ({ NEXUS_BASE_URL: b, APP_LINKDAPI_TOOL_ID: "t", APP_LINKDAPI_CREDENTIAL_ID: "c" }),
    work: ["search", { sections: {}, keywords: "planner" }]
  },
  { kind: "messaging", name: "prism", env: b => ({ APP_PRISM_BASE: b }), work: ["listThreads", {}] },
  { kind: "messaging", name: "unipile", typed: b => packed(b, KEY), env: () => ({}), work: ["listThreads", {}] },
  { kind: "crm", name: "folio", env: b => ({ MOONSHINE_FOLIO_URL: b }), work: ["listClients", {}] },
  {
    kind: "ai-steps",
    name: "direct",
    typed: b => packed(b, "invented-model", KEY),
    env: () => ({}),
    work: ["run", STEP]
  },
  {
    kind: "ai-steps",
    name: "nexus",
    env: b => ({ NEXUS_BASE_URL: b, NEXUS_TASK_READ_NEED: "t" }),
    work: ["run", STEP]
  },
  { kind: "file-reading", name: "address", typed: b => packed(b, KEY), env: () => ({}), work: ["read", PDF] },
  {
    kind: "typing-suggestions",
    name: "ai-autocomplete",
    env: b => ({ APP_AUTOCOMPLETE_BASE: b }),
    work: ["suggest", { field: "Skills", text: "a planner" }]
  },
  {
    kind: "company-logos",
    name: "people-search-lookup",
    env: b => ({ NEXUS_BASE_URL: b, APP_LINKEDIN_TOOL_ID: "t", APP_LINKEDIN_CREDENTIAL_ID: "c" }),
    work: ["find", { company: "Invented Brennholt", site: null }]
  }
];

const seen: string[] = [];
const service = http.createServer((req, res) => {
  seen.push(JSON.stringify(req.headers));
  res.writeHead(200, { "content-type": "application/json" });
  res.end("{}");
});
before(() => new Promise<void>(ok => service.listen(0, "127.0.0.1", ok)));
after(() => service.close());

for (const c of CASES)
  test(`${c.kind}/${c.name} works with the key typed in its window`, async () => {
    const base = `http://127.0.0.1:${portOf(service)}`;
    const { settings } = readSettings();
    const { connector } = await loadConnector(c.kind, c.name, {
      settings,
      env: { HOME: "/nonexistent", ...c.env(base) },
      key: c.typed ? c.typed(base) : KEY
    });
    seen.length = 0;
    const [fn, input] = c.work;
    /* the stand-in answers nothing useful: only what was sent counts */
    const said = await connector[fn](input).then(
      () => "",
      (e: unknown) => String(e)
    );
    assert.ok(seen.length > 0, `nothing was asked: ${said}`);
    assert.ok(seen[0].includes(KEY), "the typed key goes to the service");
  });
