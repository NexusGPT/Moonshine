/* One running sequence whose service runs campaigns, held in memory, for the tests of sequence-campaigns.ts. Invented data only. */
import { memoryDb } from "./_memory-db.ts";
import type { service } from "./_campaign-service.ts";
import type { CampaignRecord, JobPerson, PersonRun, Sequence } from "../stored-docs.ts";
import { runSequences } from "../sequences.ts";

export const NOW = new Date(2026, 11, 9, 12, 0);
export const YSOLDE: JobPerson = {
  id: "roster-1",
  name: "Ysolde Vantreck",
  firstName: "Ysolde",
  linkedin: "https://www.linkedin.com/in/inv-ysolde-vantreck",
  positions: [{ company: "Brivane", title: "Planner" }]
};
export const BOUND: CampaignRecord = {
  client: "cli_1",
  role: "rol_1",
  campaign: "cmp_1",
  status: "active",
  owner: "user-1",
  account: "acc-li-1",
  ownerName: "Ines"
};
const MEMBERS = {
  "user-1": {
    id: "member-1",
    name: "Ines Vandaal",
    accounts: [
      {
        id: "conn-acc-li-1",
        memberId: "member-1",
        provider: "linkedin",
        product: "LinkedIn",
        messagingAccountId: "acc-li-1",
        state: "connected",
        sample: false
      }
    ]
  }
};
export const campaignWorld = (seq: Partial<Sequence> = {}, runs: { [id: string]: object } = {}) =>
  memoryDb({
    "@members": MEMBERS,
    "x.needs": {
      v: 1,
      d: [{ uid: "n1", need: "Planner", client: "Brivane", state: "running", jobText: "An invented planner role." }]
    },
    "x.sequences": {
      v: 1,
      d: {
        list: [
          {
            id: "s1",
            name: "Planners",
            needId: "n1",
            owner: "user-1",
            state: "active",
            sent: 0,
            steps: [
              { ch: "inv", d: 0, b: "" },
              { ch: "msg", d: 3, b: "Hello {first}, about {title}.", cond: "Once the invitation is accepted" }
            ],
            ...seq
          }
        ],
        enrolled: { s1: ["roster-1"] },
        runs: { s1: runs }
      }
    },
    data: { v: 1, d: { people: [YSOLDE] } }
  });
export type World = ReturnType<typeof campaignWorld>;
export const tick = (db: World, messaging: ReturnType<typeof service>) => runSequences({ db, messaging, now: NOW });
export const campOf = (db: World): Partial<CampaignRecord> => db.doc("x.sequences").d.runs.s1["@campaign"] ?? {};
export const personOf = (db: World): Partial<PersonRun> => db.doc("x.sequences").d.runs.s1["roster-1"] ?? {};
