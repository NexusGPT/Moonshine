/* The CRM tool's actions the copy (server/app/crm-copy/) runs, kept in this connector so the core can stop naming
   them: the seven lists in the order of a run, the size of one page of each, and the detail reads.
   Today the core still holds the same names (server/app/crm-copy/lists.mjs LISTS, details.mjs READERS); the test of
   this folder checks the two agree until the core reads them from here (docs/lanes/crm-example.md, "Needs outside my
   files"). Pace: the tool's refusal for pace is its HTTP 429, read by lib/nexus/tool-tool.mjs (rateLimited). */

export const LIST_CALLS = Object.freeze(
  [
    { object: "company", action: "searchCompanies", size: 500 },
    { object: "contact", action: "searchContacts", size: 500 },
    { object: "opportunity", action: "searchOpportunities", size: 500 },
    { object: "resource", action: "searchResources", size: 500, kind: "resource" },
    { object: "candidate", action: "searchCandidates", size: 500, kind: "candidate" },
    { object: "positioning", action: "searchPositionings", size: 500 },
    { object: "action", action: "searchActions", size: 30 }
  ].map(call => Object.freeze(call))
);

export const DETAIL_CALLS = Object.freeze({
  opportunity: "getOpportunityInformation",
  company: "getCompanyInformation",
  /** The two reads of one person: its information, then its technical data. */
  person: (/** @type {string} */ kind) =>
    kind === "resource"
      ? ["getResourceInformation", "getResourceTechnicalData"]
      : ["getCandidateInformation", "getCandidateTechnicalData"]
});

/** The tool endpoint's status that means "wait before the next call". */
export const RATE_LIMITED_STATUS = 429;
