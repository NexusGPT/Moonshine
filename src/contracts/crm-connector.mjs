/* The core's one door to the CRM connector. The core never names a CRM product: it imports the names below
   from this file, and this file loads them from the connector folder at run time.

     CRM_CONNECTOR   the folder under connectors/crm/ that holds the CRM connector (it has lib/select.mjs).
                     Unset: the one folder there that has lib/select.mjs. None or more than one: an error that
                     says to set CRM_CONNECTOR.

   A community connector keeps the same file layout (lib/select.mjs, lib/constants.mjs, lib/v3/*.mjs,
   lib/nexus/*.mjs) and the same exported names. Tests load a connector's test helpers with crmConnectorUrl(). */

import { existsSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CRM_DIR = new URL("../../connectors/crm/", import.meta.url);
export const CRM_CONNECTOR_VAR = "CRM_CONNECTOR";

/** The folder name of the CRM connector the server uses. */
export function crmConnectorName(env = process.env) {
  const set = String(env[CRM_CONNECTOR_VAR] ?? "").trim();
  const has = (/** @type {string} */ d) => existsSync(fileURLToPath(new URL(`./${d}/lib/select.mjs`, CRM_DIR)));
  if (set) {
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(set) || !has(set))
      throw new Error(`[crm] ${CRM_CONNECTOR_VAR} names no folder of connectors/crm/ with lib/select.mjs`);
    return set;
  }
  const dir = fileURLToPath(CRM_DIR);
  const found = readdirSync(dir).filter(d => !d.startsWith(".") && statSync(`${dir}/${d}`).isDirectory() && has(d));
  if (found.length !== 1)
    throw new Error(
      `[crm] ${found.length} folders of connectors/crm/ hold lib/select.mjs; set ${CRM_CONNECTOR_VAR} to one of them`
    );
  return found[0];
}

/** The file URL of a file of the CRM connector, from its folder (for example "lib/v3/tests/fake-v3.mjs"). */
export const crmConnectorUrl = (/** @type {string} */ rel) => new URL(`./${crmConnectorName()}/${rel}`, CRM_DIR).href;

const load = (/** @type {string} */ rel) => import(crmConnectorUrl(rel));
const [select, constants, codes, common, person, team, ids, v3, tool, wiring] = await Promise.all([
  load("lib/select.mjs"),
  load("lib/constants.mjs"),
  load("lib/v3/codes.mjs"),
  load("lib/v3/map-common.mjs"),
  load("lib/v3/map-person.mjs"),
  load("lib/v3/team.mjs"),
  load("lib/v3/ids.mjs"),
  load("lib/v3/index.mjs"),
  load("lib/nexus/tool-tool.mjs"),
  load("lib/nexus/crm-wiring.mjs")
]);

// lib/select.mjs: the mode, the port, the wired tool call
export const { crmMode, wireCrmExecute, wiredCrmExecute, createCrmPort, decodeCrmRecordId } = select;
// lib/constants.mjs
export const { MAX_PAGE, SOON_DAYS } = constants;
// lib/v3/codes.mjs: the CRM's coded values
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
// lib/v3/map-common.mjs, lib/v3/map-person.mjs
export const { text, isoDay } = common;
export const { positionsOf, experienceOf, skillsOf, languageLevel, yearsTotal } = person;
// lib/v3/team.mjs, lib/v3/ids.mjs, lib/v3/index.mjs
export const { TEAM_TYPES, TEAM_MAX_STEPS, partnerOf } = team;
export const { needKey, personKey } = ids;
export const { readNeeds, readNeed, readPeople, readPerson, readHistory, readClients, readTeam, detailCache } = v3;
// lib/nexus/tool-tool.mjs, lib/nexus/crm-wiring.mjs: the CRM relay
export const { executeFirmTool, rateLimitedError, toolStatusFailure } = tool;
export const { wireCrmAtBoot } = wiring;
