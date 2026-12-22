/* J15: the candidate pool. A pool campaign (no need) of Team Harbour holds people from a search and
   from proactive emails and one LinkedIn inbound message (every source signed J15.1 names, with the
   website form of base's applications); CRM holds the bench of base plus Aurélie Nguyên-Lefèvre (bench end
   31 Jan 2027). The same person also stands in the pool as "Aurelie Nguyen Lefevre" from a search,
   with a different end of mission: the merge keeps the CRM facts. The Hollisant campaign receives the
   people the journey adds. */

/** @import { Moment } from "../builders/time.mjs" */
import { journeyBase } from "./common.mjs";
import { castClients } from "../builders/judged.mjs";
import { eliaNeed } from "../builders/need.mjs";
import { ELIA_NEED } from "../builders/judged.mjs";
import { campaign, campaignPeople } from "../builders/campaigns.mjs";
import { invented, personRows } from "../builders/people.mjs";
import { crmRow } from "../builders/crm.mjs";
import { daysAgo } from "../builders/time.mjs";
import { LENA, TEAM_IDS } from "../builders/identities.mjs";

export const POOL = "camp-pool-harbour";
export const AURELIE_SEARCH = "person-pool-aurelie";

export function build(/** @type {Moment} */ now) {
  const at = daysAgo(now, 2);
  const searched = [
    {
      ...invented({
        id: AURELIE_SEARCH,
        firstName: "Aurelie",
        lastName: "Nguyen Lefevre",
        headline: "Contract Manager, energy",
        company: "Invented Energy SA",
        title: "Contract Manager",
        languages: ["French", "English"],
        fetchedAt: at
      }),
      experiences: [
        {
          title: "Contract Manager",
          company: "Invented Energy SA",
          location: "Brussels, Belgium",
          startDate: "2022-03",
          endDate: "2027-03",
          description: "Mission ends in March 2027."
        }
      ]
    },
    invented({
      id: "person-pool-joost",
      firstName: "Joost",
      lastName: "Rammelaere",
      headline: "Procurement lead",
      company: "Invented Quillmere NV",
      title: "Procurement lead",
      languages: ["Dutch", "French"],
      fetchedAt: at
    })
  ];
  const mailed = [
    invented({
      id: "person-pool-ines-m",
      firstName: "Margaux",
      lastName: "Fierlantsen",
      headline: "Claims analyst",
      company: "Invented Rail SA",
      title: "Claims analyst",
      fetchedAt: at
    }),
    invented({
      id: "person-pool-ward",
      firstName: "Ward",
      lastName: "Kloosterbeke",
      headline: "Commercial project manager",
      company: "Invented Halvering BV",
      title: "Commercial project manager",
      languages: ["Dutch", "English"],
      fetchedAt: at
    })
  ];
  const inbound = [
    invented({
      id: "person-pool-lieve",
      firstName: "Lieve",
      lastName: "Wouterbeke",
      headline: "Contract administrator, ports",
      company: "Invented Brennholt NV",
      title: "Contract administrator",
      languages: ["Dutch", "English"],
      fetchedAt: at
    })
  ];
  return [
    ...journeyBase(now),
    ...castClients(),
    ...eliaNeed({ id: ELIA_NEED, ownerMemberId: LENA, createdAt: daysAgo(now, 3) }),
    ...campaign({
      id: "camp-hollisant",
      needId: ELIA_NEED,
      teamId: TEAM_IDS["Team Harbour"],
      ownerMemberId: LENA,
      createdAt: daysAgo(now, 3)
    }),
    ...campaign({
      id: POOL,
      needId: null,
      teamId: TEAM_IDS["Team Harbour"],
      ownerMemberId: LENA,
      createdAt: daysAgo(now, 30),
      poolFirst: true
    }),
    ...personRows([...searched, ...mailed, ...inbound]),
    ...campaignPeople(
      POOL,
      searched.map(p => p.id),
      at,
      "campaign search"
    ),
    ...campaignPeople(
      POOL,
      mailed.map(p => p.id),
      at,
      "proactive email"
    ),
    ...campaignPeople(
      POOL,
      inbound.map(p => p.id),
      at,
      "LinkedIn inbound"
    ),
    crmRow(
      {
        id: "crm-b05",
        name: "Aurélie Nguyên-Lefèvre",
        unit: "Projects unit",
        benchEnd: "2027-01-31",
        lastInterview: "2026-10-20"
      },
      "consultant"
    )
  ];
}
