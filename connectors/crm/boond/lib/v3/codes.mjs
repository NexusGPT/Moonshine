/* docs/CRM-MAP.md names which list labels which field. */

export const OPPORTUNITY_STATE = { 0: "Lead", 5: "Open", 1: "GO", 2: "Lost" };
/** "open" in a request and NeedLine.open: the states Lead and Open. */
export const OPEN_OPPORTUNITY_STATES = [0, 5];

export const CANDIDATE_STATE = {
  0: "Sourced",
  1: "1st Interview",
  4: "2nd Interview",
  7: "3rd Interview",
  2: "On Project",
  8: "Vivier Top Candidate",
  6: "Under Offer",
  3: "Hired",
  5: "Do not contact"
};
export const DO_NOT_CONTACT_STATE = 5;
export const RESOURCE_STATE = {
  1: "Bench",
  2: "Mission",
  6: "Staff",
  5: "Long-term absence",
  4: "Resignation recorded",
  0: "Left"
};
export const COMPANY_STATE = { 0: "Prospect", 1: "Client", 10: "Former Client" };
export const CLIENT_COMPANY_STATE = 1;

export const EXPERIENCE = {
  0: "No Experience",
  1: "1 to 2 years",
  2: "3 to 5 years",
  3: "6 to 10 years",
  4: "> 10 years"
};
/** The lower bound in years of each experience label (years_total when no position has a start). */
/** @type {{ [code: number]: number }} */
export const EXPERIENCE_FLOOR = { 0: 0, 1: 1, 2: 3, 3: 6, 4: 10 };
export const NOT_STATED = -1;

/** @type {{ [code: number]: string }} */
export const AVAILABILITY = { 0: "Immediate", 1: "< 1 month", 2: "1 to 3 months", 3: "3 months", 4: "> 3 months" };

/** CRM language level ids with their CEFR labels, then the LinkedIn-style level Moonshine uses. */
/** @type {{ [level: string]: string }} */
export const LANGUAGE_LEVEL_LABEL = {
  scolaire: "A1",
  intermediaire: "A2",
  courant: "B1",
  maternel: "B2",
  c1fluent: "C1",
  c2native: "C2"
};
/** @type {{ [cefr: string]: string }} */
export const CEFR_TO_LEVEL = {
  A1: "ELEMENTARY",
  A2: "ELEMENTARY",
  B1: "LIMITED_WORKING",
  B2: "PROFESSIONAL_WORKING",
  C1: "FULL_PROFESSIONAL",
  C2: "NATIVE_OR_BILINGUAL"
};

/** @type {{ [kind: string]: { [code: number]: string } }} */
export const ACTION_TYPE = {
  candidate: {
    13: "Note",
    1: "To do",
    0: "QM",
    12: "1st Interview",
    40: "2nd Interview",
    45: "3rd Interview",
    46: "CF Sent",
    43: "Email",
    44: "Contract proposal",
    6: "Conditional offer"
  },
  resource: {
    4: "Note",
    5: "To do",
    8: "QM",
    9: "Project follow-up",
    80: "Annual Review",
    7: "Mid-year review",
    87: "Tour of duties",
    86: "CF Sent",
    82: "Email",
    16: "GO"
  } /* A client's
     activity is made of the actions about its contacts and its requests (measured on the real CRM: 62 of 150 actions name a client, all
     of them about a contact). */,
  contact: {
    2: "Note",
    3: "Reminder / To do",
    10: "QM",
    11: "Project follow-up",
    64: "Phone Call",
    60: "Prospection",
    62: "No answer",
    65: "CF Sent",
    63: "Email",
    14: "GO"
  },
  opportunity: { 50: "Note", 51: "To do", 52: "QM", 15: "GO" },
  project: { 30: "Note", 31: "Reminder / To do", 32: "Project Follow-up", 33: "Call", 90: "Non défini" }
};

/** { code, label } of a code list; an unknown code keeps its code with label null; no code: null. */
/** @param {{ [code: number]: string }} list @param {unknown} code */
export function coded(list, code) {
  if (code === null || code === undefined || code === "" || !Number.isFinite(Number(code))) return null;
  const n = Number(code);
  return { code: n, label: list[n] ?? null };
}

/* A proposal of a person to a need (CRM says "positioning"): CRM's own steps, shown with CRM's own words, and the reasons of its two
   declines. POSITIONING_ORDER is the funnel, first step first.
   POSITIONING_CLASS is what the screens compute with: "go" is a proposal the client accepted; a proposal counts as SENT to the client from
   "CF Sent" on, and "Declined by client" counts as sent. "placed" is no state: it is a "go" whose end date is today or later. */
export const POSITIONING_STATE = {
  "0": "Idea",
  "3": "CF Sent",
  "5": "Declined by candidate / resource",
  "1": "Declined by client",
  "4": "QM",
  "2": "GO"
};
export const POSITIONING_ORDER = [0, 3, 4, 2];
export const POSITIONING_CLASS = {
  0: "idea",
  3: "sent",
  4: "meeting",
  2: "go",
  1: "declined-client",
  5: "declined-person"
};
export const POSITIONING_SENT = [3, 4, 2, 1];
export const POSITIONING_REASON = {
  "5": { "1": "Location", "2": "Feeling", "3": "No interest", "4": "Salary / Rate" },
  "1": { "1": "Lack of seniority", "2": "Skills", "3": "Price", "4": "Feeling" }
};
