/* State 'base': the sample data of Moonshine, the one state the hosted app may hold.
   Sample firm (entity, three unit teams, a partner, three members, their accounts), the client list of
   each unit, the 12 starter templates, the CRM sample, the two sample applications and the sample
   need with its criteria. Every row sample: true. Reads no file: the hosted image has no journeys/. */

/** @import { Moment } from "../builders/time.mjs" */
import { sampleFirm, SAMPLE_MEMBERS } from "../builders/org.mjs";
import { unitClients } from "../builders/clients.mjs";
import { starterTemplates } from "../builders/templates.mjs";
import { crmSample } from "../builders/crm.mjs";
import { sampleApplications } from "../builders/applications.mjs";
import { eliaNeed } from "../builders/need.mjs";
import { daysAgo } from "../builders/time.mjs";

/** Base without the sample need: the common ground of every journey state. */
export function baseCommon(/** @type {Moment} */ now) {
  return [...sampleFirm(now), ...unitClients(), ...starterTemplates(), ...crmSample(), ...sampleApplications()];
}

export const SAMPLE_NEED_ID = "need-sample-hollisant";

export function build(/** @type {Moment} */ now) {
  return [
    ...baseCommon(now),
    ...eliaNeed({ id: SAMPLE_NEED_ID, ownerMemberId: SAMPLE_MEMBERS[0].id, createdAt: daysAgo(now, 2) })
  ];
}
