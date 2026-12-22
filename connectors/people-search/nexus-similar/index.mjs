/* The people-search connector "nexus-similar": people search and similar people through the firm's LinkdAPI tool,
   called through Nexus (contract server/connectors/contracts/people-search.mjs, guide docs/connectors/people-search.md).

   create({ env }) answers the connector:
     search({ sections, keywords?, page? })  Search_People (inputOfSearch below); 25 people a page
     getProfile({ id })                       Get_Full_Profile { urn: id }
     similar({ id })                          Similar { urn: id }: the light records, no profile call per person
     cost({ action })                         one credit for each call
     connect.test({ key? })                   a Get_URN call of a handle that names nobody: an answer, even "not
                                              found", means Nexus took the key and the tool answered
   The ids and the key come from the environment, read at each call (never written in this folder):
     APP_LINKDAPI_TOOL_ID, APP_LINKDAPI_CREDENTIAL_ID   the tool and its sign-in on Nexus (the similar route's own two)
     CRM_RELAY_API_KEY (or the file CRM_RELAY_KEY_FILE)  the firm's Nexus key; a key typed in the Connect window wins
     CRM_RELAY_BASE_URL (else NEXUS_BASE_URL)            the firm's Nexus address
   With neither id set the connector answers from its recorded replies (lib/recorded/replies.json: invented people,
   written by hand), and connect.test says it is not connected and why. With one of them set it calls the tool, and a
   missing setting is the error not-connected. Errors are ConnectorError words; no message carries a key, a name or the
   vendor's own words. */

import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { keyFor } from "../../../server/connectors/keys.mjs";
import { SECTIONS } from "../../../server/connectors/contracts/people-search.mjs";
import {
  FIRM_KEY_VAR,
  FIRM_KEY_FILE_VAR,
  FIRM_BASE_URL_VAR,
  BASE_URL_VAR,
  firmKey,
  firmBaseUrl
} from "../../_lib/nexus-client/config.mjs";
import { createLinkdapi } from "./lib/index.mjs";
import { LinkdapiError } from "./lib/classify.mjs";
import { recordedExecute } from "./lib/recorded.mjs";
import { toolCall } from "./lib/tool-call.mjs";
import { personOfLight, personOfFull } from "./lib/map.mjs";

export const TOOL_VAR = "APP_LINKDAPI_TOOL_ID";
export const CREDENTIAL_VAR = "APP_LINKDAPI_CREDENTIAL_ID";
export const PAGE_SIZE = 25;
export const UNIT = "credits";
const CONNECT_HANDLE = "moonshine-connect-test-invented";
const LOG = "[people-search/nexus-similar]";

/* the section of "Select manually" -> the field of the tool's search input */
/** @type {Readonly<Record<string, string>>} */
export const SECTION_FIELDS = Object.freeze({
  ind: "industries",
  func: "functions",
  level: "seniorities",
  csize: "companySizes",
  ctype: "companyTypes",
  loc: "locations",
  lang: "languages"
});

/** The tool's search input of the contract's search input; an unknown section is the error invalid.
    @param {{ sections?: Record<string, string[] | undefined>, keywords?: string, page?: number | string }} [asked]
    @returns {Record<string, unknown> & { start: number }} */
export function inputOfSearch({ sections = {}, keywords, page } = {}) {
  /** @type {Record<string, string | string[]>} */
  const out = {};
  const k = typeof keywords === "string" ? keywords.trim() : "";
  if (k) out.keyword = k;
  for (const [s, values] of Object.entries(sections || {})) {
    if (!SECTIONS.includes(s)) throw new ConnectorError("invalid", `no section ${s}`);
    const v = (Array.isArray(values) ? values : []).filter(x => typeof x === "string" && x.trim()).map(x => x.trim());
    if (v.length) out[SECTION_FIELDS[s]] = v;
  }
  if (page != null && !(typeof page === "number" && Number.isInteger(page) && page >= 1))
    throw new ConnectorError("invalid", "page is a whole number from 1: this people search names no other page");
  return { ...out, start: page != null && page > 1 ? (page - 1) * PAGE_SIZE : 0 };
}

/** @param {unknown} v @returns {v is string} */
const filled = v => typeof v === "string" && v.trim() !== "";

/** A LinkdapiError (classify.mjs) as a ConnectorError word. @param {unknown} e */
function connectorErrorOf(e) {
  if (e instanceof ConnectorError) return e;
  if (!(e instanceof LinkdapiError)) return new ConnectorError("unavailable");
  if (e.code === "payment") return new ConnectorError("refused", "the tool's account has no credit left");
  if (e.code === "busy") return new ConnectorError(e.status === 429 ? "rate-limited" : "unavailable");
  if (e.status === 404) return new ConnectorError("not-found");
  if (e.status === 401 || e.status === 403) return new ConnectorError("refused");
  if (e.status === 400 || e.status === 422) return new ConnectorError("invalid", "the tool refused the request");
  return new ConnectorError("unavailable");
}

/** @param {import("../../../server/connectors/contracts/_shapes.mjs").Given} [given] */
export default function create({ env = process.env } = {}) {
  /** @type {string | null} */
  let typedKey = null; /* the key typed in the Connect window, kept in this process only after a connected test */

  /** { recorded: true } | { tool } (a createLinkdapi) | { missing: [setting names] }
      @returns {{ recorded: true, missing?: undefined, tool?: undefined } | { recorded?: undefined, missing: string[], tool?: undefined }
        | { recorded?: undefined, missing?: undefined, tool: ReturnType<typeof createLinkdapi> }} */
  function setup(typed = typedKey) {
    const toolId = env[TOOL_VAR],
      credentialId = env[CREDENTIAL_VAR];
    if (!filled(toolId) && !filled(credentialId)) return { recorded: true };
    /** @type {string[]} */
    const missing = [];
    if (!filled(toolId)) missing.push(TOOL_VAR);
    if (!filled(credentialId)) missing.push(CREDENTIAL_VAR);
    let envKey = null,
      base = null;
    try {
      envKey = firmKey(env);
    } catch {
      envKey = null;
    }
    const { key } = keyFor({ typed, env: envKey });
    if (!key) missing.push(`${FIRM_KEY_VAR} (or ${FIRM_KEY_FILE_VAR})`);
    try {
      base = firmBaseUrl(env);
    } catch {
      missing.push(`${FIRM_BASE_URL_VAR} (or ${BASE_URL_VAR})`);
    }
    if (missing.length || !filled(toolId) || !filled(credentialId) || !key || base === null) return { missing };
    return {
      tool: createLinkdapi({
        toolId: toolId.trim(),
        credentialId: credentialId.trim(),
        execute: toolCall({ key, base, env })
      })
    };
  }

  /** @type {ReturnType<typeof createLinkdapi> | null} */
  let recordedTool = null;
  function tool() {
    const s = setup();
    if (s.recorded)
      return (recordedTool ??= createLinkdapi({
        toolId: "recorded",
        credentialId: "recorded",
        execute: recordedExecute
      }));
    if (s.missing)
      throw new ConnectorError("not-connected", `the similar-people tool is not set up: set ${s.missing.join(", ")}`);
    return s.tool;
  }
  /** @template T @param {() => Promise<T>} fn */
  const quietly = async fn => {
    const e = console.error;
    console.error = () => {};
    try {
      return await fn();
    } finally {
      console.error = e;
    }
  };
  /** @template T @param {(t: ReturnType<typeof createLinkdapi>) => Promise<T>} fn */
  const run = async fn => {
    const t = tool();
    try {
      return await (t === recordedTool ? quietly(() => fn(t)) : fn(t));
    } catch (e) {
      throw connectorErrorOf(e);
    }
  };
  const idOf = (/** @type {{ id: string }} */ input) => {
    const id = typeof input?.id === "string" ? input.id.trim() : "";
    if (!id) throw new ConnectorError("invalid", "id is required");
    return id;
  };

  /** @satisfies {import("../../../server/connectors/contracts/people-search.mjs").PeopleSearchConnector} */
  const connector = {
    label: "Similar people through the Nexus tool",
    connect: {
      async test({ key } = {}) {
        const s = setup(filled(key) ? key.trim() : typedKey);
        if (s.recorded)
          return {
            state: "failed",
            reason: `not connected: set ${TOOL_VAR} and ${CREDENTIAL_VAR} on the server; until then the search answers its recorded invented replies`
          };
        if (s.missing) return { state: "failed", reason: `not connected: set ${s.missing.join(", ")} on the server` };
        try {
          await s.tool.resolve(`https://www.linkedin.com/in/${CONNECT_HANDLE}/`);
        } catch (e) {
          const c = connectorErrorOf(e);
          if (c.code === "not-found") {
            /* the tool answered: the key and the ids work */
          } else if (c.code === "refused")
            return {
              state: "failed",
              reason:
                e instanceof LinkdapiError && e.code === "payment"
                  ? "the tool's account has no credit left"
                  : "the key or the tool's sign-in was refused"
            };
          else if (c.code === "rate-limited")
            return { state: "failed", reason: "the tool asks to wait: test again in a minute" };
          else return { state: "failed", reason: "the tool did not answer: check the Nexus address and test again" };
        }
        if (filled(key)) typedKey = key.trim();
        console.log(`${LOG} connect test: connected`);
        return { state: "connected" };
      }
    },
    async search(input) {
      const ask = inputOfSearch(input);
      const r = await run(t => t.search(ask));
      const people = r.people.map(personOfLight).filter(p => p !== null);
      const total = r.total;
      const next =
        total !== null && ask.start + r.people.length < total && r.people.length > 0
          ? Math.floor(ask.start / PAGE_SIZE) + 2
          : null;
      return { people, total, next };
    },
    async getProfile(input) {
      const id = idOf(input);
      return personOfFull(await run(t => t.enrich(id)));
    },
    async similar(input) {
      const id = idOf(input);
      const r = await run(t => t.similar(id));
      return {
        people: r.people
          .map(personOfLight)
          .filter(p => p !== null)
          .filter(p => p.id !== id)
      };
    },
    async cost({ action }) {
      if (!["search", "profile", "similar"].includes(action))
        throw new ConnectorError("invalid", "action is search, profile or similar");
      return { amount: 1, unit: UNIT };
    }
  };
  return connector;
}
