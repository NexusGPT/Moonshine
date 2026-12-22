/* The keyword writer (AI task app-need-to-search) names a sector in a group
   "Sector: <name>"; the app gives that group its words from this table, so they are the same on every run and a person can read and grow them.
   Pure data and pure functions: no I/O, no clock, no log.

   One row per sector: key, label (shown after "Sector: "), aliases (the names the AI may give, compared without case and accents), and the broad
   words people of that sector write on a profile, in French, Dutch and English, most used first: the bare name and its short forms, the adjective,
   the "sector" and "industry" compounds, a few near names. Never a specialty, activity, department, product, tool, role or employer.
   A sector's own bare name stays even when it also names a job function; it is marked (alsoFunction) and comes last, because it makes a weak filter. The page keeps at most 40 words of an offered group (people-search.mjs
   KEY_GROUP_WORDS_MAX, _ai-search-fields.mjs `offered`), counted after the three languages are merged and doubles removed: 3 x 10 = 30 at most,
   so nothing of a group is ever cut and the three languages stay balanced.
   SHARED: a word two sectors hold, with the key that OWNS it: when two sector groups of one need both hold it, only the owner keeps it. */

export const SECTORS = Object.freeze([
  {
    key: "pharma",
    label: "pharma and life sciences",
    aliases: [
      "pharma",
      "pharmaceutical",
      "pharmaceuticals",
      "pharmaceutical industry",
      "pharmaceutical sector",
      "life sciences",
      "pharma and life sciences",
      "pharmaceutique",
      "industrie pharmaceutique",
      "farma",
      "farmaceutisch",
      "farmaceutische industrie",
      "biopharma"
    ],
    fr: [
      "pharma",
      "life sciences",
      "pharmaceutique",
      "industrie pharmaceutique",
      "secteur pharmaceutique",
      "industrie pharma",
      "biopharma",
      "biopharmaceutique"
    ],
    nl: [
      "pharma",
      "life sciences",
      "farma",
      "farmaceutisch",
      "farmaceutische industrie",
      "farmaceutische sector",
      "farmasector",
      "biofarmaceutisch"
    ],
    en: [
      "pharma",
      "life sciences",
      "pharmaceutical",
      "pharmaceuticals",
      "pharmaceutical industry",
      "pharmaceutical sector",
      "biopharma",
      "biopharmaceutical"
    ]
  },
  {
    key: "biotech",
    label: "biotech",
    aliases: ["biotech", "biotechnology", "biotechnologie", "biotechnologies", "biotech industry"],
    fr: [
      "biotech",
      "biosciences",
      "biotechnologie",
      "biotechnologies",
      "biotechnologique",
      "secteur biotech",
      "industrie biotechnologique",
      "secteur des biotechnologies"
    ],
    nl: [
      "biotech",
      "biotechnologie",
      "biowetenschappen",
      "biotechnologisch",
      "biotechsector",
      "biotechindustrie",
      "biotechnologiesector",
      "biotechnologische sector"
    ],
    en: [
      "biotech",
      "biotechnology",
      "bioscience",
      "biosciences",
      "biotech industry",
      "biotechnology industry",
      "biotech sector",
      "biotechnology sector"
    ]
  },
  {
    key: "meddev",
    label: "medical devices",
    aliases: [
      "medical devices",
      "medical device",
      "medtech",
      "medical technology",
      "dispositifs médicaux",
      "medische hulpmiddelen"
    ],
    fr: [
      "medtech",
      "dispositifs médicaux",
      "dispositif médical",
      "technologies médicales",
      "technologie médicale",
      "matériel médical",
      "industrie medtech",
      "équipements médicaux"
    ],
    nl: [
      "medtech",
      "medische hulpmiddelen",
      "medisch hulpmiddel",
      "medische technologie",
      "medische apparatuur",
      "medische toestellen",
      "medtechsector",
      "medische technologieën"
    ],
    en: [
      "medtech",
      "medical devices",
      "medical device",
      "medical technology",
      "medical equipment",
      "medtech industry",
      "medical device industry"
    ]
  },
  {
    key: "healthcare",
    label: "healthcare",
    aliases: [
      "healthcare",
      "health care",
      "health sector",
      "hospital",
      "hospitals",
      "care",
      "soins de santé",
      "secteur hospitalier",
      "zorg",
      "gezondheidszorg",
      "zorgsector"
    ],
    fr: [
      "secteur des soins",
      "milieu médical",
      "secteur hospitalier",
      "milieu hospitalier",
      "secteur médical",
      "secteur paramédical",
      "domaine médical",
      "secteur médico-social"
    ],
    nl: [
      "zorg",
      "gezondheidszorg",
      "zorgsector",
      "ziekenhuissector",
      "zorgverlening",
      "gezondheidssector",
      "ziekenhuiswereld",
      "medische sector"
    ],
    en: [
      "healthcare",
      "healthcare sector",
      "healthcare industry",
      "health sector",
      "care sector",
      "hospital sector",
      "care industry",
      "medical sector"
    ]
  },
  {
    key: "banking",
    label: "banking",
    aliases: [
      "banking",
      "bank",
      "banks",
      "banking sector",
      "banking industry",
      "retail banking",
      "banque",
      "bancaire",
      "secteur bancaire",
      "bankwezen",
      "banken",
      "banksector"
    ],
    fr: [
      "banque",
      "bancaire",
      "secteur bancaire",
      "banques",
      "milieu bancaire",
      "monde bancaire",
      "services bancaires"
    ],
    nl: ["bank", "bankwezen", "banksector", "banken", "bankensector", "bancair"],
    en: ["bank", "banking", "banking sector", "banks", "banking industry", "bank sector"]
  },
  {
    key: "insurance",
    label: "insurance",
    aliases: [
      "insurance",
      "insurer",
      "insurers",
      "insurance industry",
      "insurance sector",
      "assurance",
      "assurances",
      "verzekeringen",
      "verzekering",
      "verzekeraar",
      "verzekeringssector"
    ],
    fr: [
      "assurance",
      "assurances",
      "secteur des assurances",
      "secteur de l'assurance",
      "secteur assurance",
      "monde de l'assurance"
    ],
    nl: [
      "verzekering",
      "verzekeringen",
      "verzekeringssector",
      "verzekeringswereld",
      "verzekeringsbranche",
      "verzekeringsmarkt"
    ],
    en: [
      "insurance",
      "insurance industry",
      "insurance sector",
      "insurance market",
      "insurance business",
      "insurance services"
    ]
  },
  {
    key: "finance",
    label: "financial services",
    aliases: [
      "financial services",
      "finance",
      "financial sector",
      "financial industry",
      "fintech",
      "services financiers",
      "secteur financier",
      "financiële sector",
      "financiële dienstverlening"
    ],
    fr: [
      "services financiers",
      "fintech",
      "secteur financier",
      "industrie financière",
      "monde financier",
      "milieu financier",
      "domaine financier"
    ],
    nl: [
      "fintech",
      "financiële sector",
      "financiële dienstverlening",
      "financiële diensten",
      "financiële wereld",
      "financiële industrie",
      "financiële branche"
    ],
    en: [
      "financial services",
      "fintech",
      "financial sector",
      "financial industry",
      "finance industry",
      "financial services industry",
      "finance sector"
    ]
  },
  {
    key: "energy",
    label: "energy and utilities",
    aliases: [
      "energy",
      "energy and utilities",
      "energy or utilities",
      "energy & utilities",
      "utilities",
      "utility",
      "power",
      "energy sector",
      "utilities sector",
      "énergie",
      "secteur énergétique",
      "energie",
      "energiesector",
      "nutsbedrijven"
    ],
    fr: [
      "énergie",
      "secteur énergétique",
      "utilities",
      "énergétique",
      "secteur de l'énergie",
      "énergies renouvelables",
      "industrie énergétique"
    ],
    nl: [
      "energie",
      "energiesector",
      "nutsbedrijven",
      "nutssector",
      "hernieuwbare energie",
      "energie-industrie",
      "energiemarkt"
    ],
    en: ["energy", "utilities", "energy sector", "utility", "energy industry", "renewable energy", "utilities sector"]
  },
  {
    key: "oilgas",
    label: "oil and gas",
    aliases: [
      "oil and gas",
      "oil & gas",
      "oil",
      "gas",
      "petroleum",
      "pétrole",
      "pétrole et gaz",
      "olie en gas",
      "hydrocarbons"
    ],
    fr: [
      "pétrole et gaz",
      "pétrolier",
      "industrie pétrolière",
      "oil and gas",
      "parapétrolier",
      "hydrocarbures",
      "secteur pétrolier",
      "industrie gazière"
    ],
    nl: [
      "olie en gas",
      "olie- en gasindustrie",
      "petroleum",
      "oil and gas",
      "aardolie",
      "olie-industrie",
      "gasindustrie",
      "olie- en gassector"
    ],
    en: [
      "oil & gas",
      "oil and gas",
      "petroleum",
      "oil industry",
      "gas industry",
      "petroleum industry",
      "oil sector",
      "hydrocarbons"
    ]
  },
  {
    key: "nuclear",
    label: "nuclear",
    aliases: ["nuclear", "nuclear energy", "nuclear industry", "nuclear power", "nucléaire", "nucleair", "kernenergie"],
    fr: [
      "nucléaire",
      "industrie nucléaire",
      "secteur nucléaire",
      "énergie nucléaire",
      "nucléaire civil",
      "filière nucléaire",
      "électronucléaire",
      "domaine nucléaire"
    ],
    nl: [
      "nucleair",
      "nucleaire sector",
      "kernenergie",
      "nucleaire industrie",
      "nucleaire energie",
      "kernindustrie",
      "kernenergiesector"
    ],
    en: [
      "nuclear",
      "nuclear power",
      "nuclear industry",
      "nuclear sector",
      "nuclear energy",
      "civil nuclear",
      "nuclear energy sector"
    ]
  },
  {
    key: "telecom",
    label: "telecom",
    aliases: [
      "telecom",
      "telecoms",
      "telecommunications",
      "telco",
      "telecom market",
      "télécom",
      "télécoms",
      "télécommunications",
      "telecommunicatie"
    ],
    fr: [
      "télécom",
      "télécommunications",
      "télécoms",
      "telco",
      "secteur des télécoms",
      "télécommunication",
      "secteur télécom",
      "industrie des télécoms"
    ],
    nl: [
      "telecom",
      "telecommunicatie",
      "telco",
      "telecomsector",
      "telecommunicatiesector",
      "telecomindustrie",
      "telecommunicatie-industrie",
      "telecommarkt"
    ],
    en: [
      "telecom",
      "telecommunications",
      "telco",
      "telecoms",
      "telecom industry",
      "telecommunications industry",
      "telecom sector",
      "telecoms sector"
    ]
  },
  {
    key: "food",
    label: "food industry",
    aliases: [
      "food",
      "food industry",
      "agrifood",
      "agri-food",
      "food manufacturing",
      "food production",
      "food and beverage",
      "agroalimentaire",
      "industrie alimentaire",
      "voeding",
      "voedingsindustrie",
      "levensmiddelen"
    ],
    fr: [
      "alimentaire",
      "agroalimentaire",
      "industrie alimentaire",
      "agro-alimentaire",
      "secteur alimentaire",
      "industrie agroalimentaire"
    ],
    nl: [
      "voedingsindustrie",
      "voeding",
      "levensmiddelen",
      "voedingssector",
      "levensmiddelenindustrie",
      "voedingsmiddelen",
      "agrovoeding",
      "voedingsmiddelenindustrie"
    ],
    en: [
      "food",
      "food industry",
      "food manufacturing",
      "agrifood",
      "food and beverage",
      "food sector",
      "food and drink"
    ]
  },
  {
    key: "chemicals",
    label: "chemicals",
    aliases: ["chemicals", "chemical", "chemical industry", "chemistry", "chimie", "chemie", "petrochemicals"],
    fr: [
      "chimique",
      "industrie chimique",
      "secteur chimique",
      "pétrochimie",
      "chimie industrielle",
      "produits chimiques",
      "chimie fine"
    ],
    nl: [
      "chemische industrie",
      "chemisch",
      "chemiesector",
      "petrochemie",
      "chemische sector",
      "chemicaliën",
      "chemische nijverheid"
    ],
    en: [
      "chemicals",
      "chemical industry",
      "petrochemicals",
      "chemical sector",
      "specialty chemicals",
      "chemicals industry"
    ]
  },
  {
    key: "construction",
    label: "construction and infrastructure",
    aliases: [
      "construction",
      "construction and infrastructure",
      "building",
      "infrastructure",
      "bâtiment",
      "BTP",
      "bouw",
      "bouwsector",
      "infrastructuur"
    ],
    fr: [
      "construction",
      "bâtiment",
      "BTP",
      "secteur construction",
      "secteur du bâtiment",
      "construction et infrastructures"
    ],
    nl: ["bouw", "bouwsector", "bouwnijverheid", "bouwindustrie", "bouwwereld", "bouw en infrastructuur"],
    en: [
      "construction",
      "construction industry",
      "construction sector",
      "building industry",
      "infrastructure sector",
      "building sector",
      "construction and infrastructure"
    ]
  },
  {
    key: "rail",
    label: "rail",
    aliases: ["rail", "railway", "railways", "rail sector", "railroad", "ferroviaire", "spoor", "spoorwegen"],
    fr: [
      "ferroviaire",
      "secteur ferroviaire",
      "chemin de fer",
      "chemins de fer",
      "rail",
      "industrie ferroviaire",
      "transport ferroviaire",
      "réseau ferroviaire"
    ],
    nl: ["spoor", "spoorwegen", "spoorsector", "spoorweg", "spoorwegsector", "railsector", "spoorindustrie", "rail"],
    en: ["rail", "railroad", "railway", "railways", "rail industry", "railway sector", "rail sector", "rail transport"]
  },
  {
    key: "transport",
    label: "transport and logistics",
    aliases: [
      "transport",
      "logistics",
      "transport and logistics",
      "transportation",
      "shipping",
      "freight",
      "logistique",
      "logistiek",
      "transport en logistiek"
    ],
    fr: [
      "secteur logistique",
      "secteur du transport",
      "secteur des transports",
      "transport et logistique",
      "logistique",
      "transport"
    ],
    nl: ["logistieke sector", "transportsector", "transport en logistiek", "transportwereld", "logistiek", "transport"],
    en: [
      "logistics sector",
      "logistics industry",
      "transport sector",
      "transport and logistics",
      "transportation",
      "logistics",
      "transport"
    ],
    alsoFunction: ["logistique", "transport", "logistiek", "logistics"]
  },
  {
    key: "automotive",
    label: "automotive",
    aliases: [
      "automotive",
      "automobile",
      "car industry",
      "auto",
      "automotive industry",
      "automobile industry",
      "auto-industrie"
    ],
    fr: [
      "automobile",
      "secteur automobile",
      "industrie automobile",
      "automotive",
      "filière automobile",
      "monde automobile",
      "secteur auto",
      "industrie auto"
    ],
    nl: [
      "automotive",
      "auto-industrie",
      "autosector",
      "automobielindustrie",
      "autobranche",
      "automobielsector",
      "automobielbranche"
    ],
    en: [
      "automotive",
      "automotive industry",
      "automobile",
      "car industry",
      "automotive sector",
      "auto industry",
      "automobile industry"
    ]
  },
  {
    key: "aerospace",
    label: "aerospace",
    aliases: [
      "aerospace",
      "aeronautics",
      "aviation",
      "space",
      "aéronautique",
      "aérospatial",
      "luchtvaart",
      "ruimtevaart"
    ],
    fr: [
      "aéronautique",
      "aérospatial",
      "aérospatiale",
      "secteur aéronautique",
      "industrie aéronautique",
      "aviation",
      "aéronautique et spatial",
      "secteur spatial"
    ],
    nl: [
      "luchtvaart",
      "ruimtevaart",
      "lucht- en ruimtevaart",
      "luchtvaartsector",
      "luchtvaartindustrie",
      "aerospace",
      "aeronautica",
      "ruimtevaartsector"
    ],
    en: [
      "aerospace",
      "aviation",
      "aeronautics",
      "aerospace industry",
      "aviation industry",
      "space industry",
      "aircraft industry",
      "aerospace sector"
    ]
  },
  {
    key: "defence",
    label: "defence",
    aliases: ["defence", "defense", "military", "défense", "defensie", "defence industry", "defense industry"],
    fr: [
      "défense",
      "secteur défense",
      "industrie de défense",
      "armement",
      "industrie de l'armement",
      "défense et sécurité"
    ],
    nl: [
      "defensie",
      "defensiesector",
      "defensie-industrie",
      "defensieindustrie",
      "wapenindustrie",
      "defensie en veiligheid",
      "militaire sector"
    ],
    en: ["defense", "defence", "defence industry", "defense industry", "defence sector", "defense sector", "armament"]
  },
  {
    key: "public",
    label: "public sector",
    aliases: [
      "public sector",
      "government",
      "public administration",
      "public",
      "secteur public",
      "administration publique",
      "overheid",
      "publieke sector"
    ],
    fr: [
      "secteur public",
      "service public",
      "administration publique",
      "fonction publique",
      "pouvoirs publics",
      "services publics"
    ],
    nl: ["overheid", "publieke sector", "openbare sector", "overheidssector", "openbaar bestuur", "lokale overheid"],
    en: [
      "public sector",
      "government",
      "public service",
      "public administration",
      "civil service",
      "government sector",
      "public services"
    ]
  },
  {
    key: "retail",
    label: "retail",
    aliases: [
      "retail",
      "retailer",
      "retail sector",
      "distribution",
      "commerce de détail",
      "grande distribution",
      "detailhandel"
    ],
    fr: [
      "retail",
      "grande distribution",
      "commerce de détail",
      "secteur du retail",
      "secteur distribution",
      "secteur retail"
    ],
    nl: ["retail", "detailhandel", "retailsector", "kleinhandel", "retailwereld", "detailhandelssector"],
    en: ["retail", "retail sector", "retail industry", "retailing", "high street", "retail business", "retail trade"]
  },
  {
    key: "consumer",
    label: "consumer goods",
    aliases: [
      "consumer goods",
      "FMCG",
      "fast moving consumer goods",
      "fast-moving consumer goods",
      "CPG",
      "biens de consommation",
      "grande consommation",
      "consumentengoederen"
    ],
    fr: [
      "FMCG",
      "biens de consommation",
      "grande consommation",
      "CPG",
      "produits de consommation",
      "secteur FMCG",
      "consumer goods"
    ],
    nl: [
      "FMCG",
      "consumentengoederen",
      "CPG",
      "consumer goods",
      "consumentenproducten",
      "snelle consumptiegoederen",
      "consumptiegoederen",
      "merkartikelen"
    ],
    en: [
      "FMCG",
      "consumer goods",
      "CPG",
      "consumer products",
      "consumer packaged goods",
      "fast-moving consumer goods",
      "consumer goods industry",
      "branded goods"
    ]
  },
  {
    key: "manufacturing",
    label: "manufacturing",
    aliases: ["manufacturing", "manufacturing industry", "industrie", "industrie manufacturière", "maakindustrie"],
    fr: [
      "manufacturing",
      "secteur industriel",
      "industrie manufacturière",
      "milieu industriel",
      "secteur manufacturier",
      "filière industrielle"
    ],
    nl: [
      "manufacturing",
      "maakindustrie",
      "productie-industrie",
      "industriële sector",
      "verwerkende industrie",
      "maaksector"
    ],
    en: [
      "manufacturing",
      "industrial sector",
      "industrial manufacturing",
      "manufacturing industry",
      "manufacturing sector",
      "production industry"
    ]
  },
  {
    key: "metals",
    label: "steel and metals",
    aliases: [
      "steel",
      "metals",
      "metal",
      "steel and metals",
      "metallurgy",
      "sidérurgie",
      "métallurgie",
      "staal",
      "metaal"
    ],
    fr: [
      "métal",
      "sidérurgie",
      "métallurgie",
      "acier",
      "métaux",
      "industrie métallurgique",
      "secteur sidérurgique",
      "industrie sidérurgique"
    ],
    nl: [
      "staal",
      "staalindustrie",
      "metaal",
      "metaalindustrie",
      "metallurgie",
      "metaalsector",
      "staalsector",
      "non-ferro"
    ],
    en: ["steel", "metal", "metals", "metallurgy", "steel industry", "metal industry", "metals industry", "steelmaking"]
  },
  {
    key: "software",
    label: "software and IT",
    aliases: [
      "software",
      "IT",
      "information technology",
      "tech",
      "technology",
      "ICT",
      "software and IT",
      "informatique",
      "logiciel",
      "numérique",
      "digital"
    ],
    fr: [
      "secteur informatique",
      "secteur IT",
      "secteur numérique",
      "industrie du logiciel",
      "informatique",
      "logiciel",
      "technologies de l'information"
    ],
    nl: [
      "IT-sector",
      "ICT-sector",
      "softwaresector",
      "softwareindustrie",
      "technologiesector",
      "ICT",
      "software",
      "informatica"
    ],
    en: [
      "IT sector",
      "software industry",
      "software sector",
      "IT industry",
      "tech sector",
      "software",
      "ICT",
      "information technology"
    ],
    alsoFunction: [
      "informatique",
      "logiciel",
      "technologies de l'information",
      "ICT",
      "software",
      "informatica",
      "information technology"
    ]
  },
  {
    key: "consulting",
    label: "consulting",
    aliases: [
      "consulting",
      "consultancy",
      "advisory",
      "management consulting",
      "conseil",
      "consultance",
      "adviesbureau"
    ],
    fr: [
      "secteur du conseil",
      "conseil en management",
      "conseil aux entreprises",
      "monde du conseil",
      "consulting",
      "consultance"
    ],
    nl: ["adviessector", "consultancysector", "advieswereld", "managementadvies", "consulting", "consultancy"],
    en: [
      "management consulting",
      "consulting industry",
      "consulting sector",
      "consultancy sector",
      "consulting",
      "consultancy"
    ],
    alsoFunction: ["consulting", "consultance", "consultancy"]
  },
  {
    key: "realestate",
    label: "real estate",
    aliases: ["real estate", "property", "property sector", "immobilier", "vastgoed"],
    fr: [
      "immobilier",
      "immobilière",
      "secteur immobilier",
      "real estate",
      "patrimoine immobilier",
      "marché immobilier",
      "industrie immobilière"
    ],
    nl: ["vastgoed", "real estate", "vastgoedsector", "immobiliën", "vastgoedmarkt", "vastgoedwereld"],
    en: [
      "real estate",
      "property sector",
      "real estate industry",
      "real estate sector",
      "property market",
      "property industry"
    ]
  },
  {
    key: "media",
    label: "media",
    aliases: ["media", "publishing", "broadcasting", "médias", "presse", "mediasector"],
    fr: [
      "média",
      "médias",
      "audiovisuel",
      "presse",
      "secteur des médias",
      "édition",
      "industrie des médias",
      "monde des médias"
    ],
    nl: ["media", "mediasector", "pers", "audiovisuele sector", "mediawereld", "audiovisuele industrie"],
    en: [
      "media",
      "entertainment",
      "audiovisual",
      "publishing",
      "broadcasting",
      "media industry",
      "media sector",
      "press"
    ]
  },
  {
    key: "water",
    label: "water and environment",
    aliases: [
      "water",
      "environment",
      "water and environment",
      "environmental",
      "waste",
      "eau",
      "environnement",
      "milieu",
      "water en milieu"
    ],
    fr: [
      "eau",
      "environnemental",
      "secteur de l'eau",
      "secteur environnemental",
      "eau et environnement",
      "industrie de l'eau"
    ],
    nl: ["water", "watersector", "milieusector", "afvalsector", "waterindustrie", "water en milieu"],
    en: ["water", "water sector", "water industry", "environmental services", "environmental sector", "water utilities"]
  }
]);

const n = (/** @type {unknown} */ s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
/** A word two sectors hold -> the key that owns it (compared without case and accents). */
/** @type {Readonly<{ [word: string]: string | undefined }>} */
export const SHARED = Object.freeze({});
/** @type {("fr" | "nl" | "en")[]} */
const LANGS = ["fr", "nl", "en"];
const BY_NAME = new Map();
for (const s of SECTORS) for (const a of [s.key, s.label, ...s.aliases]) if (!BY_NAME.has(n(a))) BY_NAME.set(n(a), s);
const PREFIX = /^\s*sector\s*:\s*/i;

/** The table's row for a sector name the AI gave, or null: the whole name, else every part of "a and b", "a or b", "a & b", "a, b" naming one row. */
/** @param {unknown} name */
export function sectorOf(name) {
  const whole = BY_NAME.get(n(name));
  if (whole) return whole;
  const parts = n(name)
    .split(/\s*(?:,|&|\/|\band\b|\bor\b|\bet\b|\bou\b|\ben\b|\bof\b)\s*/)
    .filter(Boolean);
  const rows = new Set(parts.map(p => BY_NAME.get(p)).filter(Boolean));
  return parts.length && rows.size === 1 && parts.every(p => BY_NAME.has(p)) ? [...rows][0] : null;
}
/** A keyword group of the AI: a concept and its words in each language. @typedef {{ concept: string, fr: string[], nl: string[], en: string[], from?: string, __key?: string }} KeywordGroup */
export const isSectorGroup = (/** @type {{ concept?: unknown } | null | undefined} */ g) =>
  typeof g?.concept === "string" && PREFIX.test(g.concept);
export const SECTOR_NAME_MAX_WORDS = 5;
export const SECTOR_GROUPS_MAX = 2;
/** @param {unknown} name */
function doubleOf(name) {
  const parts = n(name)
    .split(/\s*(?:,|&|\/|\band\b|\bet\b|\ben\b)\s*/)
    .filter(Boolean);
  if (parts.length < 2) return [];
  const rows = parts.map(p => BY_NAME.get(p) || null);
  if (rows.some(r => !r)) return [];
  return [...new Set(rows)];
}

/** The mapped keyword groups -> the same list when no group is a sector group; else a new list where a known sector's group carries the
    table's label and words (its `from` kept), two groups of one key are one (the first one's place and from), a word another group holds leaves
    the sector group (the first group never changes), and a word two sector groups hold stays only with its owner (SHARED) or the first. */
/** @param {KeywordGroup[]} keywords @param {(reason: string) => void} [onDrop] */
export function applySectorWords(keywords, onDrop = () => {}) {
  if (!Array.isArray(keywords) || !keywords.some(isSectorGroup)) return keywords;
  /** @type {KeywordGroup[]} */
  const out = [];
  /** @type {Map<string, KeywordGroup>} */
  const byKey = new Map();
  let count = 0;
  const put = (/** @type {(typeof SECTORS)[number]} */ row, /** @type {KeywordGroup} */ g) => {
    if (byKey.has(row.key)) return;
    if (count >= SECTOR_GROUPS_MAX) {
      onDrop("more than two sectors");
      return;
    }
    count += 1;
    const s = {
      concept: `Sector: ${row.label}`,
      fr: [...row.fr],
      nl: [...row.nl],
      en: [...row.en],
      from: g.from,
      __key: row.key
    };
    byKey.set(row.key, s);
    out.push(s);
  };
  for (const g of keywords) {
    if (!isSectorGroup(g)) {
      out.push(g);
      continue;
    }
    const name = g.concept.replace(PREFIX, "").trim().replace(/\s+/g, " ");
    if (!name) {
      onDrop("no sector name");
      continue;
    }
    if (name.split(" ").length > SECTOR_NAME_MAX_WORDS) {
      onDrop("sector name over 5 words");
      continue;
    }
    const row = sectorOf(name);
    if (row) {
      put(row, g);
      continue;
    }
    const two = doubleOf(name);
    if (two.length >= 2) {
      two.forEach(r => put(r, g));
      continue;
    }
    if (count >= SECTOR_GROUPS_MAX) {
      onDrop("more than two sectors");
      continue;
    }
    count += 1;
    out.push({ ...g, concept: `Sector: ${name}` });
  }
  const sectors = out.filter(isSectorGroup),
    others = out.filter(g => !isSectorGroup(g));
  const otherWords = new Set(others.flatMap(g => LANGS.flatMap(l => (Array.isArray(g[l]) ? g[l] : []))).map(n));
  const seen = new Map(); /* word -> the sector group that keeps it */
  for (const s of sectors)
    for (const l of LANGS)
      for (const w of s[l]) {
        const k = n(w);
        if (seen.has(k)) continue;
        const holders = sectors.filter(x => LANGS.some(m => x[m].some(y => n(y) === k)));
        seen.set(k, holders.find(x => x.__key && x.__key === SHARED[k]) || holders[0]);
      }
  for (const s of sectors)
    for (const l of LANGS) s[l] = s[l].filter(w => !otherWords.has(n(w)) && seen.get(n(w)) === s);
  for (const s of sectors) delete s.__key;
  return out.filter(g => !isSectorGroup(g) || LANGS.some(l => g[l].length));
}
