/* The core's one door to the CRM connector. The core never names a CRM product: it imports the names below
   from this file, and this file loads them from the connector folder at run time.

     CRM_CONNECTOR   the folder under connectors/crm/ that holds the CRM connector (it has lib/select.ts).
                     Unset: the one folder there that has lib/select.ts. None or more than one: an error that
                     says to set CRM_CONNECTOR.

   A community connector keeps the same file layout (lib/select.ts, lib/constants.ts, lib/v3/*.mjs,
   lib/nexus/*.mjs) and the same exported names. Tests load a connector's test helpers with crmConnectorUrl(). */

import { existsSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CRM_DIR = new URL("../../connectors/crm/", import.meta.url);
export const CRM_CONNECTOR_VAR = "CRM_CONNECTOR";

/** The folder name of the CRM connector the server uses. */
export function crmConnectorName(env = process.env) {
  const set = String(env[CRM_CONNECTOR_VAR] ?? "").trim();
  const has = (d: string) => existsSync(fileURLToPath(new URL(`./${d}/lib/select.ts`, CRM_DIR)));
  if (set) {
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(set) || !has(set))
      throw new Error(`[crm] ${CRM_CONNECTOR_VAR} names no folder of connectors/crm/ with lib/select.ts`);
    return set;
  }
  const dir = fileURLToPath(CRM_DIR);
  const found = readdirSync(dir).filter(d => !d.startsWith(".") && statSync(`${dir}/${d}`).isDirectory() && has(d));
  if (found.length !== 1)
    throw new Error(
      `[crm] ${found.length} folders of connectors/crm/ hold lib/select.ts; set ${CRM_CONNECTOR_VAR} to one of them`
    );
  return found[0];
}

/** The file URL of a file of the CRM connector, from its folder (for example "lib/v3/tests/fake-v3.mjs"). */
export const crmConnectorUrl = (rel: string) => new URL(`./${crmConnectorName()}/${rel}`, CRM_DIR).href;

const load = (rel: string) => import(crmConnectorUrl(rel));
const [select, constants, codes, common, person, team, ids, v3, tool, wiring] = await Promise.all([
  load("lib/select.ts"),
  load("lib/constants.ts"),
  load("lib/v3/codes.ts"),
  load("lib/v3/map-common.ts"),
  load("lib/v3/map-person.ts"),
  load("lib/v3/team.ts"),
  load("lib/v3/ids.ts"),
  load("lib/v3/index.ts"),
  load("lib/nexus/tool-tool.ts"),
  load("lib/nexus/crm-wiring.ts")
]);

// lib/select.ts: the mode, the port, the wired tool call
export const { crmMode, wireCrmExecute, wiredCrmExecute, createCrmPort, decodeCrmRecordId } = select;
// lib/constants.ts
export const { MAX_PAGE, SOON_DAYS } = constants;
// lib/v3/codes.ts: the CRM's coded values
export const {
  ACTION_TYPE,
  AVAILABILITY,
  CANDIDATE_STATE,
  COMPANY_STATE,
  DO_NOT_CONTACT_STATE,
  NOT_STATED,
  OPEN_OPPORTUNITY_STATES,
  OPPORTUNITY_STATE,
  POSITIONING_CLASS,
  POSITIONING_REASON,
  POSITIONING_SENT,
  POSITIONING_STATE,
  RESOURCE_STATE,
  coded
} = codes;
// lib/v3/map-common.ts, lib/v3/map-person.ts
export const { text, isoDay } = common;
export const { positionsOf, experienceOf, skillsOf, languageLevel, yearsTotal } = person;
// lib/v3/team.ts, lib/v3/ids.ts, lib/v3/index.ts
export const { TEAM_TYPES, TEAM_MAX_STEPS, partnerOf } = team;
export const { needKey, personKey } = ids;
export const { readNeeds, readNeed, readPeople, readPerson, readHistory, readClients, readTeam, detailCache } = v3;
// lib/nexus/tool-tool.ts, lib/nexus/crm-wiring.ts: the CRM relay
export const { executeFirmTool, rateLimitedError, toolStatusFailure } = tool;
export const { wireCrmAtBoot } = wiring;
