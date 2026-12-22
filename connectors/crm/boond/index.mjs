/* The example CRM connector (kind crm, docs/connectors/crm.md): the five functions of the contract on the seed's
   reads of lib/, calling the CRM through a Nexus tool.

   It also offers the People page's saved views: views() and viewPeople({ id, after? }) (lib/connector/views.mjs).
   create({ env, now? }) answers the connector (now: the clock of the views, a test's fixed day). From the environment (names only; a value is never logged or answered):
     CRM_TOOL_ID, CRM_CREDENTIAL_ID   the Nexus tool and the credential that reach the CRM (lib/nexus/crm-wiring.mjs)
     CRM_RELAY_API_KEY (or the file CRM_RELAY_KEY_FILE), CRM_RELAY_BASE_URL   the Nexus key and address, read at call
                                      time (lib/nexus/tool-client.mjs); a key typed on Connections reaches connect.test
     CRM_WRITES                       "1" turns the connector's writes on; off by default (lib/connector/guard.mjs)
   With both ids set the connector calls the tool ("live"). Without them it answers its hand-written recorded replies
   (lib/connector/recorded/, invented data) and connect.test answers failed, naming the missing variables ("recorded").
   Every call goes through the writes switch: a read passes, a change of the CRM only with the switch on, a send never.
   The product's name stays in this folder: the label says "CRM". */

/** @import { Signal, Deps } from "./lib/connector/reads.mjs" */
import { crmExecuteFromEnv } from "./lib/nexus/crm-wiring.mjs";
import { FIRM_KEY_VAR } from "../../_lib/nexus-client/config.mjs";
import { callCrm } from "./lib/call.mjs";
import { isRecord } from "../../_lib/outside.mjs";
import { codeOf } from "../../../server/connectors/errors.mjs";
import { guardExecute, writesOn } from "./lib/connector/guard.mjs";
import { recordedExecute } from "./lib/connector/recorded.mjs";
import { listNeeds, getNeed, listPeople, getPerson, listClients } from "./lib/connector/reads.mjs";
import { LIST_CALLS, DETAIL_CALLS } from "./lib/connector/copy-calls.mjs";
import { views, viewPeople } from "./lib/connector/views.mjs";

export const LABEL = "CRM (example connector, through a Nexus tool)";
const NOT_SET_UP_RE = /not set up/i;

/** execute that notes, for the call it serves, a pace refusal and a missing setting (so the error word is right). */
/** @param {(action: string, input: { [name: string]: unknown }) => Promise<unknown>} execute @param {Signal} signal */
function noting(execute, signal) {
  return async (/** @type {string} */ action, /** @type {{ [name: string]: unknown }} */ input) => {
    try {
      return await execute(action, input);
    } catch (e) {
      if (isRecord(e) && (e.rateLimited || e.toolStatus === 429)) signal.rateLimited = true;
      if (codeOf(e) === "unavailable" && NOT_SET_UP_RE.test(isRecord(e) ? String(e.message ?? "") : ""))
        signal.notSetUp = true;
      throw e;
    }
  };
}

/** @param {{ env?: { [name: string]: string | undefined }, now?: () => Date }} [given] */
export default function create({ env = process.env, now = () => new Date() } = {}) {
  const writes = writesOn(env);
  const toolFor = (/** @type {{ [name: string]: string | undefined }} */ e) => crmExecuteFromEnv(e);
  const { missing, execute: liveExecute } = toolFor(env);
  const mode = missing.length ? "recorded" : "live";
  const execute = guardExecute(mode === "live" ? liveExecute : recordedExecute, { writes });
  /** deps of one function call: its own signal. */
  const deps = (run = execute) => {
    /** @type {Signal} */
    const signal = {};
    return { execute: noting(run, signal), now, signal };
  };

  async function test(/** @type {{ key?: string }} */ { key } = {}) {
    if (missing.length) {
      return {
        state: "failed",
        reason: `the CRM tool is not set up on the server: ${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} not set; until then the connector answers its recorded invented replies`
      };
    }
    const typed = typeof key === "string" && key.trim() ? key.trim() : null;
    const run = typed ? guardExecute(toolFor({ ...env, [FIRM_KEY_VAR]: typed }).execute, { writes: false }) : execute;
    const d = deps(run);
    try {
      await callCrm(d, "searchCompanies", { sort: "creationDate", order: "desc", page: 1, maxResults: 1 });
      return { state: "connected" };
    } catch {
      if (d.signal.rateLimited)
        return { state: "failed", reason: "the CRM tool asks to wait before the next call: test again in a minute" };
      if (d.signal.notSetUp)
        return {
          state: "failed",
          reason: "the Nexus key of the CRM tool is not set: type it here or set it on the server"
        };
      return {
        state: "failed",
        reason: "the CRM tool did not answer the test: check the key and the tool on the server"
      };
    }
  }

  return {
    label: LABEL,
    mode,
    writes,
    execute,
    copy: { lists: LIST_CALLS, details: DETAIL_CALLS },
    connect: { test },
    listNeeds: (/** @type {Parameters<typeof listNeeds>[1]} */ input) => {
      const d = deps();
      return listNeeds(d, input);
    },
    getNeed: (/** @type {Parameters<typeof getNeed>[1]} */ input) => {
      const d = deps();
      return getNeed(d, input);
    },
    listPeople: (/** @type {Parameters<typeof listPeople>[1]} */ input) => {
      const d = deps();
      return listPeople(d, input);
    },
    getPerson: (/** @type {Parameters<typeof getPerson>[1]} */ input) => {
      const d = deps();
      return getPerson(d, input);
    },
    listClients: (/** @type {Parameters<typeof listClients>[1]} */ input) => {
      const d = deps();
      return listClients(d, input);
    },
    views: async () => views(),
    viewPeople: (/** @type {Parameters<typeof viewPeople>[1]} */ input) => {
      const d = deps();
      return viewPeople(d, input);
    }
  };
}
