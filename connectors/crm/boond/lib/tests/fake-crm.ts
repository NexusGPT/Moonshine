/* Every name, unit and date here is INVENTED.
   It records every call ({ action, input }) so tests can count them. No network. */

import { fold, matchesAllWords } from "../../../sample/lib/fold.ts";

const POLES = [
  { id: "31", type: "pole", attributes: { name: "Unit North" } },
  { id: "32", type: "pole", attributes: { name: "Unit South" } }
];
const AGENCY = { id: "1", type: "agency", attributes: { name: "Invented Agency" } };
const rel = poleId => ({
  mainManager: { data: { id: "900", type: "resource" } },
  agency: { data: { id: "1", type: "agency" } },
  pole: { data: poleId ? { id: poleId, type: "pole" } : null }
});

const resource = (id, firstName, lastName, state, poleId, availability) => ({
  id,
  type: "resource",
  attributes: {
    canShowTechnicalData: true,
    canShowActions: true,
    civility: 0,
    firstName,
    lastName,
    creationDate: "2025-01-02T09:00:00+0100",
    updateDate: "2026-11-02T09:00:00+0100",
    reference: `REF-${id}`,
    typeOf: 0,
    state,
    isVisible: true,
    thumbnail: "",
    skills: "invented skills",
    mobilityAreas: [],
    title: "Invented consultant",
    availability,
    realAvailability: availability,
    forceAvailability: false,
    averageDailyPriceExcludingTax: 0,
    email1: "",
    email2: "",
    email3: "",
    phone1: "",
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
    experience: 3,
    references: [],
    languages: [],
    socialNetworks: []
  },
  relationships: rel(poleId)
});
const candidate = (id, firstName, lastName, poleId, updateDate) => ({
  id,
  type: "candidate",
  attributes: {
    creationDate: "2025-03-01T09:00:00+0100",
    updateDate,
    civility: 0,
    firstName,
    lastName,
    state: 1,
    typeOf: 0,
    isVisible: true,
    thumbnail: "",
    availability: 0,
    skills: "invented skills",
    diplomas: [],
    mobilityAreas: [],
    activityAreas: [],
    globalEvaluation: "",
    languages: [],
    expertiseAreas: [],
    experience: 2,
    references: [],
    evaluations: [],
    tools: [],
    title: "Invented candidate",
    email1: "",
    email2: "",
    email3: "",
    phone1: "",
    phone2: "",
    town: "Invented Town",
    country: "Invented Country",
    source: { typeOf: 0, detail: "" },
    numberOfResumes: 1,
    numberOfActivePositionings: 0,
    socialNetworks: [],
    canShowTechnicalData: true,
    canShowActions: true
  },
  relationships: rel(poleId)
});

type Input = {
  id?: string;
  keywords?: string;
  maxResults?: number;
  resourceStates?: unknown;
  perimeterPoles?: unknown;
  returnMoreData?: string;
  data?: {
    attributes: { typeOf: number; startDate: string; text: string };
    relationships: { dependsOn: { data: { id: string; type: string } } };
  };
};

export function startFakeCrm() {
  const state = {
    resources: [
      resource("101", "Nora", "Elstrand", 1, "31", "2027-01-10"),
      resource("102", "Pim", "Vaskelaar", 1, "31", "2026-12-28"),
      resource("103", "Ilse", "Brontmark", 1, "32", "immediate"),
      resource("7", "Tobit", "Ramsgaard", 2, "31", "2027-06-01")
    ],
    candidates: [
      candidate("7", "Lieke", "Ostervald", "31", "2026-11-20T10:00:00+0100"),
      candidate("8", "Sander", "Moëlenkamp", "32", "2026-11-25T10:00:00+0100"),
      candidate("9", "Fenja", "Wittebrood", null, "2026-10-05T10:00:00+0100")
    ],
    actions: [
      {
        id: "5001",
        type: "action",
        attributes: { typeOf: 12, startDate: "2026-10-01T09:00:00+0200", text: "Invented first interview note." },
        relationships: { dependsOn: { data: { id: "8", type: "candidate" } } }
      },
      {
        id: "5002",
        type: "action",
        attributes: { typeOf: 13, startDate: "2026-11-01T09:00:00+0100", text: "Invented plain note." },
        relationships: { dependsOn: { data: { id: "8", type: "candidate" } } }
      },
      {
        id: "5003",
        type: "action",
        attributes: { typeOf: 40, startDate: "2026-09-12T09:00:00+0200", text: "Invented second interview." },
        relationships: { dependsOn: { data: { id: "7", type: "candidate" } } }
      }
    ],
    nextAction: 6000,
    notFoundAs: "throw",
    /** Override the next answer of an action: { [action]: result | Error } (used once). */
    override: {}
  };
  const calls: { action: string; input: Input }[] = [];
  /* The live Nexus route answers an unknown id with an ERROR (code EXTERNAL_TOOL_EXECUTION_FAILED, "HTTP 404"), which the
     firm's tool client throws as code "not-found". `state.notFoundAs = "result"` keeps the older
     JSON:API form { errors: [{ status: "404" }] } so both stay tested. */
  const notFound = () => {
    if (state.notFoundAs === "result") return { errors: [{ status: "404", code: "404", title: "Not Found" }] };
    throw Object.assign(new Error("Tool endpoint responded with HTTP 404"), { code: "not-found" });
  };
  const page = (rows, input) => rows.slice(0, Math.min(Number(input.maxResults) || 30, 500));
  const envelope = (rows, total) => ({ meta: { totals: { rows: total } }, data: rows, included: [AGENCY, ...POLES] });
  const previousOf = (kind, id) => {
    const mine = state.actions.filter(
      a => a.relationships.dependsOn.data.id === id && a.relationships.dependsOn.data.type === kind
    );
    mine.sort((x, y) => Date.parse(y.attributes.startDate) - Date.parse(x.attributes.startDate));
    return mine[0] ? { typeOf: mine[0].attributes.typeOf, startDate: mine[0].attributes.startDate } : undefined;
  };

  async function execute(action, input: Input = {}) {
    calls.push({ action, input: structuredClone(input) });
    if (action in state.override) {
      const o = state.override[action];
      delete state.override[action];
      if (o instanceof Error) throw o;
      return o;
    }
    switch (action) {
      case "searchResources": {
        let rows = state.resources.filter(
          r => input.resourceStates === undefined || r.attributes.state === input.resourceStates
        );
        if (input.perimeterPoles !== undefined)
          rows = rows.filter(r => r.relationships.pole.data?.id === String(input.perimeterPoles));
        return envelope(page(rows, input), rows.length);
      }
      case "searchCandidates": {
        let rows = state.candidates.filter(
          c =>
            !input.keywords ||
            matchesAllWords(String(input.keywords), `${c.attributes.firstName} ${c.attributes.lastName}`)
        );
        rows = [...rows].sort((x, y) => Date.parse(y.attributes.updateDate) - Date.parse(x.attributes.updateDate));
        if (input.returnMoreData === "previousAction")
          rows = rows.map(c => ({
            ...c,
            attributes: { ...c.attributes, previousAction: previousOf("candidate", c.id) }
          }));
        return envelope(page(rows, input), rows.length);
      }
      case "getResource":
      case "getCandidate": {
        const list = action === "getResource" ? state.resources : state.candidates;
        const row = list.find(r => r.id === String(input.id));
        return row ? { meta: {}, data: row, included: [AGENCY, ...POLES] } : notFound();
      }
      case "getResourceActions":
      case "getCandidateActions": {
        const kind = action === "getResourceActions" ? "resource" : "candidate";
        return {
          meta: {},
          data: state.actions.filter(
            a => a.relationships.dependsOn.data.id === String(input.id) && a.relationships.dependsOn.data.type === kind
          ),
          included: []
        };
      }
      case "getAction": {
        const a = state.actions.find(x => x.id === String(input.id));
        return a ? { meta: {}, data: a, included: [] } : notFound();
      }
      case "createAction": {
        const d = input.data;
        if (!d) throw new Error("createAction: no data");
        const a = {
          id: String(state.nextAction++),
          type: "action",
          attributes: { ...d.attributes },
          relationships: { dependsOn: { data: { ...d.relationships.dependsOn.data } } }
        };
        state.actions.push(a);
        return { meta: {}, data: a, included: [] };
      }
      case "deleteAction": {
        const i = state.actions.findIndex(x => x.id === String(input.id));
        if (i < 0) return notFound();
        state.actions.splice(i, 1);
        return { meta: {}, data: null };
      }
      default:
        return { errors: [{ status: "400", title: `unknown action ${action}` }] };
    }
  }
  return { execute, calls, state, fold };
}
