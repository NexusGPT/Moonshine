/* A fake of the firm's CRM tool for the v3 reads. No network.
   execute(action, input) answers like the tool's `result`; `calls` records { action, input }; `override[action]`
   replaces the next answer once (an object, or an Error to throw). */

const MANAGER = { id: "900", type: "resource", attributes: { firstName: "Mara", lastName: "Velthuis" } };
const COMPANIES = [
  { id: "701", type: "company", attributes: { name: "Invented Client SA" } },
  { id: "702", type: "company", attributes: { name: "Invented Quillmere NV" } }
];
const AGENCY = { id: "1", type: "agency", attributes: { name: "Invented Agency" } };
const mgr = {
  mainManager: { data: { id: "900", type: "resource" } },
  agency: { data: { id: "1", type: "agency" } },
  pole: { data: null }
};

export const EMAIL = "invented.person@example.invalid";
export const PHONE = "+00 000 000 0001";
export const FREE_TEXT = "INVENTED-FREE-TEXT-COMMENT";

const opportunity = (id, state, creationDate, startDate, place, companyId, extra = {}) => ({
  id,
  type: "opportunity",
  attributes: {
    creationDate,
    title: `Invented need ${id}`,
    reference: `AO-${id}`,
    typeOf: 0,
    mode: 1,
    state,
    stateReason: { typeOf: 0, detail: "" },
    place,
    isVisible: true,
    startDate,
    endDate: "",
    closingDate: "",
    answerDate: "",
    duration: 0,
    currency: 0,
    exchangeRate: 1,
    currencyAgency: 0,
    exchangeRateAgency: 1,
    turnoverWeightedExcludingTax: 0,
    estimatesExcludingTax: 0,
    turnoverEstimatedExcludingTax: 0,
    expertiseArea: "",
    activityAreas: [],
    origin: { detail: "", typeOf: 0 },
    tools: [],
    numberOfActivePositionings: 0,
    canShowContact: true,
    canShowCompany: true,
    updateDate: creationDate,
    ...extra
  },
  relationships: {
    ...mgr,
    contact: { data: { id: "300", type: "contact" } },
    company: { data: companyId ? { id: companyId, type: "company" } : null },
    parsingJob: { data: null }
  }
});

const candidateRow = (id, a) => ({
  id,
  type: "candidate",
  attributes: {
    creationDate: "2026-11-02T09:00:00+0100",
    updateDate: "2026-11-20T09:00:00+0100",
    civility: 0,
    state: 0,
    typeOf: 0,
    isVisible: true,
    thumbnail: "",
    availability: -1,
    skills: "",
    diplomas: [],
    mobilityAreas: [],
    activityAreas: [],
    globalEvaluation: "",
    languages: [],
    expertiseAreas: [],
    experience: -1,
    references: [],
    evaluations: [],
    tools: [],
    title: "",
    email1: EMAIL,
    email2: "",
    email3: "",
    phone1: PHONE,
    phone2: "",
    town: "",
    country: "",
    source: { typeOf: 0, detail: "" },
    numberOfResumes: 1,
    numberOfActivePositionings: 0,
    socialNetworks: [],
    canShowTechnicalData: true,
    canShowActions: true,
    ...a
  },
  relationships: { ...mgr }
});
const resourceRow = (id, a) => ({
  id,
  type: "resource",
  attributes: {
    canShowTechnicalData: true,
    canShowActions: true,
    civility: 0,
    creationDate: "2025-04-01T09:00:00+0200",
    updateDate: "2026-11-01T09:00:00+0100",
    reference: `R-${id}`,
    typeOf: 0,
    state: 1,
    isVisible: true,
    thumbnail: "",
    skills: "",
    mobilityAreas: [],
    title: "",
    availability: "",
    realAvailability: "",
    forceAvailability: false,
    averageDailyPriceExcludingTax: 0,
    email1: EMAIL,
    email2: "",
    email3: "",
    phone1: PHONE,
    phone2: "",
    currency: 0,
    exchangeRate: 1,
    currencyAgency: 0,
    exchangeRateAgency: 1,
    numberOfResumes: 1,
    numberOfActivePositionings: 0,
    tools: [],
    expertiseAreas: [],
    activityAreas: [],
    diplomas: [],
    experience: -1,
    references: [],
    languages: [],
    socialNetworks: [],
    ...a
  },
  relationships: { ...mgr, hrManager: { data: { id: "900", type: "resource" } } }
});

export function fixtures() {
  const candidates = [
    candidateRow("801", {
      firstName: "Joris",
      lastName: "Vandermeulen",
      title: "Invented contract manager",
      state: 5,
      experience: 3,
      availability: 0,
      town: "Invented Town",
      country: "Invented Country",
      skills: "Contracts, Claims; Tendering\nFIDIC, contracts",
      tools: [
        { tool: "SAP", level: 2 },
        { tool: "Tendering", level: 1 }
      ],
      languages: [
        { language: "French", level: "c2native" },
        { language: "Dutch", level: "courant" }
      ],
      socialNetworks: [
        { network: "twitter", url: "https://example.invalid/x" },
        { network: "linkedin", url: "https://www.linkedin.com/in/invented-person-801" }
      ],
      creationDate: "2026-11-15T09:00:00+0100"
    }),
    candidateRow("802", {
      firstName: "Elke",
      lastName: "Brosens",
      title: "",
      state: 1,
      experience: -1,
      availability: -1,
      creationDate: "2026-10-01T09:00:00+0200"
    }),
    candidateRow("803", {
      firstName: "Ruud",
      lastName: "Kalfsbeek",
      title: "Invented buyer",
      state: 0,
      experience: 2,
      availability: 2,
      creationDate: "2026-09-01T09:00:00+0200"
    })
  ];
  const resources = [
    resourceRow("601", {
      firstName: "Saar",
      lastName: "Doomernik",
      title: "Invented consultant",
      availability: "2027-01-01",
      realAvailability: "2027-01-15",
      experience: 4,
      skills: "Planning",
      languages: [{ language: "English", level: "c1fluent" }]
    }),
    resourceRow("602", { firstName: "Tijs", lastName: "Ovaere", availability: "immediate", realAvailability: "" })
  ];
  const info = {
    "candidate:801": {
      ...candidates[0],
      attributes: { ...candidates[0].attributes, numberOfActivePositionings: 2, informationComments: FREE_TEXT }
    },
    "candidate:802": candidates[1],
    "candidate:803": candidates[2],
    "resource:601": { ...resources[0], attributes: { ...resources[0].attributes, numberOfActivePositionings: 1 } }
  };
  const tech = {
    "candidate:801": {
      id: "801",
      type: "candidate",
      attributes: {
        title: "Invented contract manager",
        description: "Invented description.",
        skills: "Contracts, Claims",
        experience: 3,
        training: "Invented training course",
        summary: "Invented summary of the profile.",
        languages: [
          { language: "French", level: "c2native" },
          { language: "Dutch", level: "courant" },
          { language: "German", level: "scolaire" },
          { language: "Spanish", level: "intermediaire" },
          { language: "Italian", level: "maternel" },
          { language: "English", level: "c1fluent" },
          { language: "Latin", level: "unknown-level" }
        ],
        diplomas: ["Invented Master of Law", ""],
        tools: [],
        activityAreas: [],
        expertiseAreas: [],
        references: [
          {
            id: "r1",
            title: "Invented claims lead",
            company: "Invented Rail SA",
            location: "Invented City",
            startMonth: "3",
            startYear: "2016",
            endMonth: "6",
            endYear: "2019",
            skills: "",
            description: "Invented role text."
          },
          {
            id: "r2",
            title: "Invented contract manager",
            company: "Invented Quillmere NV",
            location: "",
            startMonth: "",
            startYear: "2019",
            endMonth: "",
            endYear: "",
            skills: "",
            description: ""
          },
          {
            id: "r3",
            title: "Invented trainee",
            company: "Invented Halvering BV",
            location: "",
            startDate: "2014-09-01",
            endDate: "2015-08-31",
            skills: "",
            description: ""
          }
        ]
      }
    },
    "candidate:802": {
      id: "802",
      type: "candidate",
      attributes: {
        title: "",
        description: "",
        skills: "",
        experience: -1,
        training: "",
        summary: "",
        languages: [],
        diplomas: [],
        tools: [],
        references: []
      }
    },
    "candidate:803": {
      id: "803",
      type: "candidate",
      attributes: {
        title: "Invented buyer",
        description: "Invented description only.",
        skills: "",
        experience: 2,
        training: "",
        summary: "",
        languages: [],
        diplomas: [],
        tools: [],
        references: [{ id: "x", title: "Invented role", company: "", location: "", startYear: "", endYear: "" }]
      }
    },
    "resource:601": {
      id: "601",
      type: "resource",
      attributes: {
        title: "Invented consultant",
        description: "",
        skills: "Planning",
        experience: 4,
        training: "",
        summary: "",
        languages: [{ language: "English", level: "c1fluent" }],
        diplomas: [],
        tools: [],
        references: []
      }
    }
  };
  const opportunities = [
    opportunity("401", 0, "2026-12-01T10:00:00+0100", "2027-01-05", "Invented City", "701"),
    opportunity("402", 5, "2026-11-28T10:00:00+0100", "", "", "702"),
    opportunity("403", 1, "2026-11-20T10:00:00+0100", "2026-12-15", "", null),
    opportunity("404", 2, "2026-11-30T10:00:00+0100", "immediate", "", "701")
  ];
  const oppInfo = {
    401: {
      ...opportunities[0],
      attributes: {
        ...opportunities[0].attributes,
        description: "Invented need description.",
        criteria: "Invented criteria."
      }
    },
    402: { ...opportunities[1], attributes: { ...opportunities[1].attributes, description: "", criteria: "" } }
  };
  const companies = [
    {
      id: "701",
      type: "company",
      attributes: {
        name: "Invented Client SA",
        expertiseArea: "Invented energy",
        state: 1,
        informationComments: FREE_TEXT,
        website: "",
        thumbnail: "https://example.invalid/logo-701.png",
        phone1: PHONE,
        town: "Invented Town",
        country: "Invented Country",
        creationDate: "2026-01-01T09:00:00+0100",
        updateDate: "2026-01-01T09:00:00+0100",
        socialNetworks: []
      },
      relationships: { ...mgr }
    },
    {
      id: "702",
      type: "company",
      attributes: {
        name: "Invented Quillmere NV",
        expertiseArea: "",
        state: 0,
        informationComments: "",
        website: "",
        thumbnail: "",
        phone1: "",
        town: "",
        country: "",
        creationDate: "2025-06-01T09:00:00+0200",
        updateDate: "2025-06-01T09:00:00+0200",
        socialNetworks: []
      },
      relationships: { ...mgr }
    }
  ];
  const action = (id, typeOf, startDate, t, depId, depType) => ({
    id,
    type: "action",
    attributes: {
      startDate,
      creationDate: startDate,
      typeOf,
      text: t,
      numberOfFiles: 0,
      canReadAction: true,
      canWriteAction: false
    },
    relationships: {
      mainManager: { data: { id: "900", type: "resource" } },
      dependsOn: { data: { id: depId, type: depType } },
      relatedActions: { data: [] }
    }
  });
  const actions = [
    action("5101", 43, "2026-10-02T10:00:00+0200", "Invented email note.", "801", "candidate"),
    action("5102", 12, "2026-11-12T10:00:00+0100", "Invented interview note.", "801", "candidate"),
    action("5103", 13, "2026-09-01T10:00:00+0200", "", "801", "candidate"),
    action("5201", 9, "2026-11-01T10:00:00+0100", "Invented follow-up.", "601", "resource")
  ];
  return { candidates, resources, info, tech, opportunities, oppInfo, companies, actions };
}

type Input = {
  id?: string;
  keywords?: string;
  maxResults?: number;
  opportunityStates?: unknown;
  resourceStates?: unknown;
};

export function startFakeV3() {
  const f = fixtures();
  const calls: { action: string; input: Input }[] = [];
  const override = {};
  const notFound = () => ({ errors: [{ status: "404", title: "Not Found" }] });
  const list = (rows, input, included) => ({
    meta: { totals: { rows: rows.length } },
    data: rows.slice(0, Math.min(Number(input.maxResults) || 30, 500)),
    included
  });
  const kw = (input, s) => !input.keywords || s.toLowerCase().includes(String(input.keywords).toLowerCase());
  async function execute(action, input: Input = {}) {
    calls.push({ action, input: structuredClone(input) });
    if (action in override) {
      const o = override[action];
      delete override[action];
      if (o instanceof Error) throw o;
      return typeof o === "function" ? o(input) : o;
    }
    switch (action) {
      case "searchOpportunities": {
        const rows = f.opportunities.filter(
          o =>
            (input.opportunityStates === undefined || o.attributes.state === input.opportunityStates) &&
            kw(input, o.attributes.title)
        );
        return list(rows, input, [AGENCY, MANAGER, ...COMPANIES]);
      }
      case "getOpportunityInformation":
        return f.oppInfo[String(input.id)]
          ? { meta: {}, data: f.oppInfo[String(input.id)], included: [AGENCY, MANAGER, ...COMPANIES] }
          : notFound();
      case "searchCandidates":
        return list(
          f.candidates.filter(c => kw(input, `${c.attributes.firstName} ${c.attributes.lastName}`)),
          input,
          [AGENCY, MANAGER]
        );
      case "searchResources":
        return list(
          f.resources.filter(
            r =>
              (input.resourceStates === undefined || r.attributes.state === input.resourceStates) &&
              kw(input, `${r.attributes.firstName} ${r.attributes.lastName}`)
          ),
          input,
          [AGENCY, MANAGER]
        );
      case "getCandidateInformation":
        return f.info[`candidate:${input.id}`]
          ? { meta: {}, data: f.info[`candidate:${input.id}`], included: [AGENCY, MANAGER] }
          : notFound();
      case "getResourceInformation":
        return f.info[`resource:${input.id}`]
          ? { meta: {}, data: f.info[`resource:${input.id}`], included: [AGENCY, MANAGER] }
          : notFound();
      case "getCandidateTechnicalData":
        return f.tech[`candidate:${input.id}`]
          ? { meta: {}, data: f.tech[`candidate:${input.id}`], included: [] }
          : notFound();
      case "getResourceTechnicalData":
        return f.tech[`resource:${input.id}`]
          ? { meta: {}, data: f.tech[`resource:${input.id}`], included: [] }
          : notFound();
      case "getCandidateActions":
      case "getResourceActions": {
        const type = action === "getCandidateActions" ? "candidate" : "resource";
        return {
          meta: { totals: { rows: 0 } },
          data: f.actions.filter(
            a => a.relationships.dependsOn.data.id === String(input.id) && a.relationships.dependsOn.data.type === type
          ),
          included: []
        };
      }
      case "searchCompanies":
        return list(
          f.companies.filter(c => kw(input, c.attributes.name)),
          input,
          [AGENCY, MANAGER]
        );
      default:
        return { errors: [{ status: "400", title: "unknown action" }] };
    }
  }
  return { execute, calls, override, fixtures: f };
}
