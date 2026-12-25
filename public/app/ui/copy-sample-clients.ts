/* SAMPLE: the clients of the invented copy of the CRM (copy-sample.ts), with their contacts and open requests. */
export type SampleContactRow = [
  id: string,
  first: string,
  last: string,
  role: string,
  team: string | null,
  mail: string
];
export type SampleRequestRow = [
  id: string,
  reference: string | null,
  title: string,
  contact: string | null,
  place: string | null,
  received: string
];
type SampleClientRow = [
  cid: string,
  name: string,
  town: string | null,
  country: string | null,
  website: string | null,
  sector: string | null,
  contacts: SampleContactRow[],
  needs: SampleRequestRow[]
];

export const CLIENTS_ROWS: SampleClientRow[] = [
  /* the clients of the demo's own needs (_data/data.ts, _kit/team.ts) */
  [
    "client-northvale",
    "Northvale Grid",
    "Brussels",
    "Belgium",
    "https://northvale-grid.example",
    "Energy grids",
    [
      [
        "sample-contact-5",
        "Mirabeth",
        "Ounsley",
        "Project director",
        "Grid Projects",
        "mirabeth.ounsley@northvale-grid.example"
      ],
      ["sample-contact-6", "Taddeo", "Vrenhalt", "Contract lead", "Team West", "taddeo.vrenhalt@northvale-grid.example"]
    ],
    [
      ["need-northvale-1", "REQ-0011", "Contract & Claims Manager", "sample-contact-5", "Brussels", "2026-12-01"],
      ["need-northvale-2", "REQ-0012", "Bid Manager", "sample-contact-6", "Brussels", "2026-11-26"]
    ]
  ],
  [
    "client-helix",
    "Helix Biologics",
    "Leuven",
    "Belgium",
    "https://helix-biologics.example",
    "Pharma",
    [
      [
        "sample-contact-7",
        "Ilsabet",
        "Corrowyn",
        "Head of validation",
        "Team Central",
        "ilsabet.corrowyn@helix-biologics.example"
      ]
    ],
    [
      ["need-helix-1", "REQ-0013", "Validation Engineer", "sample-contact-7", "Leuven", "2026-11-18"],
      ["need-helix-2", "REQ-0014", "HSE Advisor", null, "Leuven", "2026-11-24"]
    ]
  ],
  [
    "client-fresco",
    "Fresco Market Group",
    "Ghent",
    "Belgium",
    "https://fresco-market.example",
    "Retail",
    [["sample-contact-8", "Pell", "Hasterwick", "Talent partner", "Loyalty", "pell.hasterwick@fresco-market.example"]],
    [["need-fresco-1", "REQ-0015", "Loyalty Program Manager", "sample-contact-8", "Ghent", "2026-11-20"]]
  ],
  [
    "client-brivane",
    "Brivane Group",
    "Lyon",
    "France",
    "https://brivane.example.test",
    "Data and software",
    [
      ["sample-contact-1", "Maelis", "Drovanek", "Head of data", "Team North", "maelis.drovanek@brivane.example.test"],
      [
        "sample-contact-2",
        "Oskarn",
        "Telbrisse",
        "Talent partner",
        "Team North",
        "oskarn.telbrisse@brivane.example.test"
      ]
    ],
    [["need-brivane-1", "REQ-0001", "Data engineer", "sample-contact-1", "Belgium", "2026-11-02"]]
  ],
  [
    "client-lumenhal",
    "Lumenhal SAS",
    "Nantes",
    "France",
    "https://lumenhal.example.test",
    "Construction",
    [
      [
        "sample-contact-3",
        "Ferelith",
        "Ambrecourt",
        "Works director",
        "Works",
        "ferelith.ambrecourt@lumenhal.example.test"
      ]
    ],
    [["need-lumenhal-1", "REQ-0002", "Site works manager", "sample-contact-3", "Nantes", "2026-11-20"]]
  ],
  [
    "client-ostrelle",
    "Ostrelle SA",
    "Lille",
    "France",
    null,
    "Engineering",
    [["sample-contact-4", "Joryn", "Kastelvar", "Hiring desk", null, "hiring.ostrelle@example.test"]],
    [["need-ostrelle-1", null, "Quantity surveyor", null, null, "2026-11-15"]]
  ],
  ["client-talmerei", "Talmerei", null, null, "https://talmerei.example.test", null, [], []],
  [
    "client-kadenwyck",
    "Kadenwyck",
    null,
    null,
    null,
    null,
    [],
    [["need-kadenwyck-1", null, "Safety engineer for a food plant", null, null, "2026-10-28"]]
  ]
];
