/* The example CRM connector (kind crm, docs/connectors/crm.md): the five functions of the contract on the seed's
   reads of lib/, calling the CRM through a Nexus tool.

   It also offers the People page's saved views: views() and viewPeople({ id, after? }) (lib/connector/views.ts).
   create({ env, key?, now? }) answers the connector (now: the clock of the views, a test's fixed day). From the environment (names only; a value is never logged or answered):
     CRM_TOOL_ID, CRM_CREDENTIAL_ID   the Nexus tool and the credential that reach the CRM (lib/nexus/crm-wiring.ts)
     CRM_RELAY_API_KEY (or the file CRM_RELAY_KEY_FILE), CRM_RELAY_BASE_URL   the Nexus key and address, read at call
                                      time (lib/nexus/tool-client.ts); a key typed on Connections wins
     CRM_WRITES                       "1" turns the connector's writes on; off by default (lib/connector/guard.ts)
   With both ids set the connector calls the tool ("live"). Without them, loaded alone, it answers its hand-written
   recorded replies (lib/connector/recorded/, invented data) and connect.test answers failed, naming the missing variables
   ("recorded"). connect.needsKey says that it waits while an id or the key is missing: a running server refuses it then,
   so no invented person is shown as the agency's own.
   Every call goes through the writes switch: a read passes, a change of the CRM only with the switch on, a send never.
   The product's name stays in this folder: the label says "CRM". */

import { NEXUS_LOGO } from "../../_lib/logos.ts";
import type { Signal } from "./lib/connector/reads.ts";
import { crmExecuteFromEnv } from "./lib/nexus/crm-wiring.ts";
import { FIRM_KEY_VAR, firmKey } from "../../_lib/nexus-client/config.ts";
import { callCrm } from "./lib/call.ts";
import { isRecord } from "../../_lib/outside.ts";
import { codeOf } from "../../../server/connectors/errors.ts";
import { guardExecute, writesOn } from "./lib/connector/guard.ts";
import { recordedExecute } from "./lib/connector/recorded.ts";
import { listNeeds, getNeed, listPeople, getPerson, listClients } from "./lib/connector/reads.ts";
import { LIST_CALLS, DETAIL_CALLS } from "./lib/connector/copy-calls.ts";
import { views, viewPeople } from "./lib/connector/views.ts";

export const LABEL = "Example CRM, through a Nexus tool";
const NOT_SET_UP_RE = /not set up/i;

/** execute that notes, for the call it serves, a pace refusal and a missing setting (so the error word is right). */
function noting(execute: (action: string, input: { [name: string]: unknown }) => Promise<unknown>, signal: Signal) {
  return async (action: string, input: { [name: string]: unknown }) => {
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

export default function create({
  env = process.env,
  key: kept = null,
  now = () => new Date()
}: {
  env?: { [name: string]: string | undefined };
  key?: string | null;
  now?: () => Date;
} = {}) {
  const writes = writesOn(env);
  const envWith = (key: string | null) => (key ? { ...env, [FIRM_KEY_VAR]: key } : env);
  const toolFor = (key: string | null) => crmExecuteFromEnv(envWith(key));
  const { missing, execute: liveExecute } = toolFor(kept);
  const mode = missing.length ? "recorded" : "live";
  const execute = guardExecute(mode === "live" ? liveExecute : recordedExecute, { writes });
  /** deps of one function call: its own signal. */
  const deps = (run = execute) => {
    const signal: Signal = {};
    return { execute: noting(run, signal), now, signal };
  };

  /** Whether a Nexus key can be read now, where a call reads it: typed, in the environment or in its file. */
  const hasKey = () => {
    try {
      return firmKey(envWith(kept)) !== "";
    } catch {
      return false;
    }
  };

  async function test({ key }: { key?: string } = {}) {
    if (missing.length) {
      return {
        state: "failed",
        reason: `the CRM tool is not set up on the server: ${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} not set; until then the connector answers its recorded invented replies`
      };
    }
    const typed = typeof key === "string" && key.trim() ? key.trim() : null;
    const run = typed ? guardExecute(toolFor(typed).execute, { writes: false }) : execute;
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
    logo: NEXUS_LOGO,
    example: true,
    mode,
    writes,
    execute,
    copy: { lists: LIST_CALLS, details: DETAIL_CALLS },
    connect: { needsKey: async () => missing.length > 0 || !hasKey(), test },
    listNeeds: (input: Parameters<typeof listNeeds>[1]) => {
      const d = deps();
      return listNeeds(d, input);
    },
    getNeed: (input: Parameters<typeof getNeed>[1]) => {
      const d = deps();
      return getNeed(d, input);
    },
    listPeople: (input: Parameters<typeof listPeople>[1]) => {
      const d = deps();
      return listPeople(d, input);
    },
    getPerson: (input: Parameters<typeof getPerson>[1]) => {
      const d = deps();
      return getPerson(d, input);
    },
    listClients: (input: Parameters<typeof listClients>[1]) => {
      const d = deps();
      return listClients(d, input);
    },
    views: async () => views(),
    viewPeople: (input: Parameters<typeof viewPeople>[1]) => {
      const d = deps();
      return viewPeople(d, input);
    }
  };
}
