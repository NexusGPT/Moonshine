/* The invented people of the 'demo' state, held here (the hosted image has no journeys/ folder).
   Every name is invented. Employers are invented, except one person who works at a client of the
   Projects unit, so the client rule sets them aside. */

const exp = (
  /** @type {string} */ title,
  /** @type {string} */ company,
  /** @type {string} */ startDate,
  /** @type {string | null} */ endDate = null
) => ({
  title,
  company,
  location: "Brussels, Belgium",
  startDate,
  endDate,
  description: null
});
const lang = (/** @type {[string, string][]} */ ...pairs) => pairs.map(([name, level]) => ({ name, level }));

/** @type {[string, string, string, string, ReturnType<typeof lang>, ReturnType<typeof exp>[], string[]][]} */
const SPEC = [
  [
    "demo-p01",
    "Arnaud",
    "Ververshoek",
    "Contract & Claim Manager, EPC energy projects | FIDIC",
    lang(["French", "native"], ["Dutch", "professional"], ["English", "fluent"]),
    [
      exp("Contract & Claim Manager", "Halvemaan Tavelund NV", "2018-02"),
      exp("Contract Manager", "Kortelaan Grid Services", "2014-09", "2018-01"),
      exp("Procurement Officer", "Oudeberg Utilities", "2011-09", "2014-08")
    ],
    ["Université de Valmorel · Master of Laws · 2006-2011"]
  ],
  [
    "demo-p02",
    "Lotte",
    "Bergenhuyse",
    "Claims Manager, rail infrastructure",
    lang(["Dutch", "native"], ["French", "professional"], ["English", "fluent"]),
    [
      exp("Claims Manager", "Spoorwerken Lindehof", "2019-05"),
      exp("Commercial Project Manager", "Brugstraat Mistrelle BV", "2015-03", "2019-04"),
      exp("Junior Engineer", "Brugstraat Mistrelle BV", "2013-09", "2015-02")
    ],
    ["Hogeschool Rivierland · Master in Civil Engineering · 2008-2013"]
  ],
  [
    "demo-p03",
    "Yanis",
    "Moreau-Dekeyzer",
    "Contract Manager, substations and cables",
    lang(["French", "native"], ["English", "fluent"], ["Dutch", "basic"]),
    [
      exp("Contract Manager", "Voltaweg Projects SA", "2017-10"),
      exp("Project Controller", "Voltaweg Projects SA", "2013-06", "2017-09"),
      exp("Analyst", "Clairmarais Conseil", "2011-09", "2013-05")
    ],
    ["École de Gestion de Valmorel · Master in Business Engineering · 2006-2011"]
  ],
  [
    "demo-p04",
    "Femke",
    "Doornikhove",
    "Commercial Project Manager, offshore wind",
    lang(["Dutch", "native"], ["English", "fluent"], ["French", "professional"]),
    [
      exp("Commercial Project Manager", "Noordzee Eskerline NV", "2020-01"),
      exp("Contract Administrator", "Havendok Corvanto BV", "2016-02", "2019-12")
    ],
    ["KU Ravelstein · Master in Industrial Engineering · 2010-2015"]
  ],
  [
    "demo-p05",
    "Bastien",
    "Lefrancq-Oost",
    "Procurement & Contract Lead, utilities",
    lang(["French", "native"], ["Dutch", "professional"], ["English", "professional"]),
    [
      exp("Procurement & Contract Lead", "Maasvallei Water SA", "2016-04"),
      exp("Buyer", "Maasvallei Water SA", "2012-09", "2016-03"),
      exp("Intern", "Ardennes Logistique", "2012-02", "2012-06")
    ],
    ["Université de Valmorel · Master in Commercial Engineering · 2007-2012"]
  ],
  [
    "demo-p06",
    "Ilona",
    "Verstraelen-Mbaye",
    "Contract Manager, tunnels and roads",
    lang(["Dutch", "native"], ["French", "fluent"], ["English", "fluent"]),
    [
      exp("Contract Manager", "Tunnelbouw Scheldeoord", "2018-08"),
      exp("Quantity Surveyor", "Tunnelbouw Scheldeoord", "2014-09", "2018-07"),
      exp("Site Engineer", "Wegenbouw Kempenland", "2012-09", "2014-08")
    ],
    ["Hogeschool Rivierland · Master in Construction Management · 2007-2012"]
  ],
  [
    "demo-p07",
    "Cédric",
    "Hautecloque",
    "Senior Claims Expert, delay analysis",
    lang(["French", "native"], ["English", "fluent"], ["Dutch", "professional"]),
    [
      exp("Senior Claims Expert", "Delta Forensic Partners", "2015-01"),
      exp("Claims Analyst", "Delta Forensic Partners", "2010-09", "2014-12"),
      exp("Planner", "Montgarnier Construction", "2008-09", "2010-08")
    ],
    ["Université de Valmorel · Master in Civil Engineering · 2003-2008"]
  ],
  [
    "demo-p08",
    "Saar",
    "Vlietinckx",
    "Contract Manager, energy transmission",
    lang(["Dutch", "native"], ["French", "professional"], ["English", "fluent"]),
    [
      exp("Contract Manager", "Hoogspanning Oostrand", "2019-09"),
      exp("Legal Advisor", "Kantoor Meerhout", "2015-09", "2019-08")
    ],
    ["KU Ravelstein · Master of Laws · 2010-2015"]
  ],
  [
    "demo-p09",
    "Mehdi",
    "Van Asbroeck",
    "Contract & Procurement Manager, pharma plants",
    lang(["French", "native"], ["Dutch", "fluent"], ["English", "fluent"]),
    [
      exp("Contract & Procurement Manager", "Pharmabouw Gentpoort", "2017-03"),
      exp("Buyer", "Industriepark Zuidkaai", "2012-10", "2017-02")
    ],
    ["École de Gestion de Valmorel · Master in Management · 2007-2012"]
  ],
  [
    "demo-p10",
    "Jolien",
    "Kastelijns",
    "Junior Contract Administrator",
    lang(["Dutch", "native"], ["English", "professional"]),
    [exp("Contract Administrator", "Bouwgroep Lindeveld", "2023-09")],
    ["Hogeschool Rivierland · Bachelor in Business Management · 2020-2023"]
  ],
  [
    "demo-p11",
    "Thomas",
    "Delcourt-Haenen",
    "Project Manager, building works",
    lang(["French", "native"], ["English", "professional"]),
    [
      exp("Project Manager", "Habitat Sablière SA", "2018-01"),
      exp("Site Manager", "Habitat Sablière SA", "2014-09", "2017-12")
    ],
    []
  ],
  [
    "demo-p12",
    "Nora",
    "Elskamp",
    "Contract Manager at Calderwyn NV",
    lang(["Dutch", "native"], ["French", "fluent"], ["English", "fluent"]),
    [
      exp("Contract Manager", "Calderwyn NV", "2019-06"),
      exp("Contract Officer", "Gasleiding Westerkwartier", "2015-09", "2019-05")
    ],
    ["KU Ravelstein · Master in Commercial Engineering · 2010-2015"]
  ],
  // New people of today's campaign run (to review).
  [
    "demo-p13",
    "Kobe",
    "Raepsaet",
    "Contract Manager, port infrastructure",
    lang(["Dutch", "native"], ["French", "professional"], ["English", "fluent"]),
    [
      exp("Contract Manager", "Havenbedrijf Kreekrak", "2018-04"),
      exp("Engineer", "Havenbedrijf Kreekrak", "2014-09", "2018-03")
    ],
    ["KU Ravelstein · Master in Civil Engineering · 2009-2014"]
  ],
  [
    "demo-p14",
    "Clémence",
    "Vandenmeersch",
    "Claims & Change Manager, rail",
    lang(["French", "native"], ["Dutch", "professional"], ["English", "fluent"]),
    [
      exp("Claims & Change Manager", "Ferrovia Brabantia", "2020-02"),
      exp("Contract Analyst", "Ferrovia Brabantia", "2016-09", "2020-01")
    ],
    ["Université de Valmorel · Master of Laws · 2011-2016"]
  ],
  [
    "demo-p15",
    "Wannes",
    "Goethals-Ribeiro",
    "Procurement Manager, energy",
    lang(["Dutch", "native"], ["English", "fluent"]),
    [
      exp("Procurement Manager", "Energiewerk Dijleveld", "2017-11"),
      exp("Buyer", "Energiewerk Dijleveld", "2013-09", "2017-10")
    ],
    ["Hogeschool Rivierland · Master in Business Engineering · 2008-2013"]
  ],
  // Pool people (no need yet).
  [
    "demo-p16",
    "Anaïs",
    "Brouckaert",
    "Young graduate, commercial engineering",
    lang(["French", "native"], ["Dutch", "professional"], ["English", "fluent"]),
    [exp("Intern", "Clairmarais Conseil", "2025-02", "2025-06")],
    ["Université de Valmorel · Master in Commercial Engineering · 2020-2025"]
  ],
  [
    "demo-p17",
    "Jens",
    "Ooghewal",
    "Contract Administrator, open to work",
    lang(["Dutch", "native"], ["English", "fluent"]),
    [exp("Contract Administrator", "Bouwgroep Lindeveld", "2021-03", "2026-10")],
    ["Hogeschool Rivierland · Bachelor in Construction · 2017-2020"]
  ],
  [
    "demo-p18",
    "Romane",
    "Fiévez-Kindt",
    "Junior Buyer, industry",
    lang(["French", "native"], ["English", "professional"], ["Dutch", "basic"]),
    [exp("Junior Buyer", "Ardennes Logistique", "2024-01")],
    ["École de Gestion de Valmorel · Master in Management · 2018-2023"]
  ]
];

/** The demo people in the contract's `person` shape. */
export function demoPeople(/** @type {string} */ fetchedAt) {
  return SPEC.map(([id, firstName, lastName, headline, languages, experiences, education]) => ({
    id,
    firstName,
    lastName,
    headline,
    location: { city: "Brussels", country: "Belgium" },
    profileUrl: null,
    languages,
    experiences,
    education,
    notice: null,
    fetchedAt,
    sample: true
  }));
}
