/* State 'base': the sample data of Moonshine, the one state the hosted app may hold.
   Sample firm (entity, three unit teams, a partner, three members, their accounts), the client list of
   each unit, the 12 starter templates, the CRM sample, the two sample applications and the sample
   need with its criteria. Every row sample: true. Reads no file: the hosted image has no journeys/. */

import type { Moment } from "../builders/time.ts";
import { sampleFirm, SAMPLE_MEMBERS } from "../builders/org.ts";
import { unitClients } from "../builders/clients.ts";
import { starterTemplates } from "../builders/templates.ts";
import { crmSample } from "../builders/crm.ts";
import { sampleApplications } from "../builders/applications.ts";
import { eliaNeed } from "../builders/need.ts";
import { daysAgo } from "../builders/time.ts";

/** Base without the sample need: the common ground of every journey state. */
export function baseCommon(now: Moment) {
  return [...sampleFirm(now), ...unitClients(), ...starterTemplates(), ...crmSample(), ...sampleApplications()];
}

export const SAMPLE_NEED_ID = "need-sample-hollisant";

export function build(now: Moment) {
  return [
    ...baseCommon(now),
    ...eliaNeed({ id: SAMPLE_NEED_ID, ownerMemberId: SAMPLE_MEMBERS[0].id, createdAt: daysAgo(now, 2) })
  ];
}
