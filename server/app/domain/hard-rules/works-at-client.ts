// Hard rule (a): the person's current employer is a client of the firm.
import { RULES, RULE_REASONS } from "../ranking/constants.ts";
import { sameCompany } from "./company-name.ts";

export type Experience = { title: string; company: string; endDate: string | null };
export type Client = { id: string; name: string; ownClient: boolean };

/** The person's current jobs: the experiences with no end date. */
export const currentJobs = (experiences: Experience[]): Experience[] => experiences.filter(e => e.endDate === null);

/**
 * In: the person's experiences and the client list. Only clients with `ownClient: true` count.
 * Computation: each current job's company is folded (company-name.ts) and compared with each client's folded name.
 * Out: null when no current employer is a client; else the rule hit, naming the client and the job.
 */
export const worksAtClient = ({
  experiences,
  clients
}: {
  experiences: Experience[];
  clients: Client[];
}): null | {
  rule: string;
  reason: string;
  clientId: string;
  clientName: string;
  job: { title: string; company: string };
} => {
  const ofFirm = clients.filter(c => c.ownClient === true);
  for (const job of currentJobs(experiences)) {
    const client = ofFirm.find(c => sameCompany(c.name, job.company));
    if (client) {
      return {
        rule: RULES.atClient,
        reason: RULE_REASONS.atClient,
        clientId: client.id,
        clientName: client.name,
        job: { title: job.title, company: job.company }
      };
    }
  }
  return null;
};
